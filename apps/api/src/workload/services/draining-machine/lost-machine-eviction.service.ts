/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { settleSequentially } from '../../../common/utils/concurrency/sequential-async.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { CommittedEventPublisher } from '../../../infra/database/services/committed-event-publisher.service';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import type { Machine } from '../../../machine/entities/machine.entity';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import { erasedByRevocation } from '../../../machine/utils/machine-revocation.util';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import { DRAINING_WORKLOAD_LOCK_TTL_SECONDS } from '../../constants/draining-machine.constants';
import { WORKLOAD_WORKER_LIMITS } from '../../constants/workload.constants';
import { WorkloadEvents } from '../../constants/workload-events.constants';
import {
	GRACEFUL_STOP,
	STOP_CAUSE_REASON,
} from '../../constants/workload-stop.constants';
import { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../enums/workload-owner-kind.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadStoppedEvent } from '../../events/workload-stopped.event';
import {
	machineLost,
	machineSilent,
} from '../../managers/actions/workload.action';
import { automaticServiceWorkloadIds } from '../../queries/leaving-machine-services.query';
import { WorkloadRepository } from '../../repositories/workload.repository';
import {
	type LeavingTerms,
	stopCauseFor,
} from '../../utils/leaving-terms.util';
import { getStateChangeLockKey } from '../../utils/lock-key.util';
import { relocationEnded } from '../../utils/relocation-deadline.util';
import { STOPPED_RUNTIME_INTENT } from '../../utils/runtime/workload-runtime-intent.util';
import { abandonedBackup } from '../../utils/state/abandoned-backup.util';

const MACHINE_GONE_REASON =
	'The host withdrew the machine of this sandbox while it was offline, and the sandbox had no backup. Its disk is lost. Delete it and create a new sandbox.';

const MACHINE_ERASED_REASON =
	'Snapflow had to stop service on the machine of this sandbox for legal reasons, and the sandbox had no backup when the machine was erased. Its disk is lost. Delete it and create a new sandbox.';

const MACHINE_HELD_REASON =
	'Snapflow had to stop service on the machine of this sandbox for legal reasons, and the machine has stayed out of reach since. The sandbox had no backup, so Snapflow can no longer recover its disk. Delete it and create a new sandbox.';

const ABANDONED_AFTER_SILENT_MILLISECONDS = MILLISECONDS_PER_DAY;

const RESTING_STATES = [WorkloadState.STOPPED, WorkloadState.ERROR];

function lostReason(revoked: boolean, erased: boolean): string {
	if (erased) return MACHINE_ERASED_REASON;
	return revoked ? MACHINE_HELD_REASON : MACHINE_GONE_REASON;
}

@Injectable()
export class LostMachineEvictionService {
	private readonly logger = new Logger(LostMachineEvictionService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloads: WorkloadRepository,
		private readonly locks: RedisLockProvider,
		private readonly committedEvents: CommittedEventPublisher
	) {}

	async settle(machine: Machine, terms: LeavingTerms): Promise<void> {
		if (!machineLost(machine)) return;
		const ended = relocationEnded(machine);
		const relocating = terms.automaticStay
			? await automaticServiceWorkloadIds(this.entityManager, machine.id, terms)
			: [];
		await this.changeAll(
			machine.id,
			{
				id: { $nin: relocating },
				state: WorkloadState.MACHINE_UNAVAILABLE,
				desiredState: { $ne: WorkloadDesiredState.DESTROYED },
			},
			(workload) => {
				const cause = stopCauseFor(terms, workload);
				return {
					state: WorkloadState.STOPPED,
					desiredState: WorkloadDesiredState.STOPPED,
					startWaitUntil: null,
					fundsStoppedAt: null,
					stopRequest: GRACEFUL_STOP,
					...abandonedBackup(workload),
					...(cause && {
						stopRequest: { ...GRACEFUL_STOP, cause },
						errorReason: STOP_CAUSE_REASON[cause],
					}),
				};
			},
			{ stops: true }
		);
		await this.changeAll(
			machine.id,
			{
				ownerKind: WorkloadOwnerKind.SANDBOX,
				desiredState: {
					$nin: [WorkloadDesiredState.DESTROYED, WorkloadDesiredState.ARCHIVED],
				},
				state: WorkloadState.ERROR,
				recoverable: true,
				backupState: BackupState.COMPLETED,
				backupSnapshot: { $ne: null },
			},
			() => ({ desiredState: WorkloadDesiredState.ARCHIVED })
		);
		const revoked = machine.state === MachineState.REVOKED;
		const erased =
			revoked && (await erasedByRevocation(this.entityManager, machine.id));
		if (
			!erased &&
			!(ended && machineSilent(machine, ABANDONED_AFTER_SILENT_MILLISECONDS))
		) {
			return;
		}
		await this.changeAll(
			machine.id,
			{
				ownerKind: WorkloadOwnerKind.SANDBOX,
				desiredState: { $ne: WorkloadDesiredState.DESTROYED },
				pending: false,
				state: { $in: RESTING_STATES },
				$or: [
					{ backupState: { $ne: BackupState.COMPLETED } },
					{ backupSnapshot: null },
				],
			},
			() => ({
				state: WorkloadState.ERROR,
				desiredState: WorkloadDesiredState.STOPPED,
				machineId: null,
				recoverable: false,
				errorReason: lostReason(revoked, erased),
			})
		);
	}

	private async changeAll(
		machineId: string,
		where: FilterQuery<Workload>,
		change: (workload: Workload) => Partial<Workload>,
		{ stops = false } = {}
	): Promise<void> {
		const workloads = await this.entityManager.find(
			Workload,
			{ $and: [{ machineId }, where] },
			{ limit: WORKLOAD_WORKER_LIMITS.drainingSandboxBatchSize }
		);
		await settleSequentially(workloads, async (workload) => {
			const { id, state, pending } = workload;
			try {
				await this.locks.runExclusive(
					getStateChangeLockKey(id),
					DRAINING_WORKLOAD_LOCK_TTL_SECONDS,
					async () => {
						const updated = await this.workloads.updateWhere(id, {
							updateData: change(workload),
							whereCondition: { machineId, state, pending },
							runtimeIntent: stops ? STOPPED_RUNTIME_INTENT : undefined,
						});
						if (!stops) return;
						this.committedEvents.publish(
							WorkloadEvents.STOPPED,
							new WorkloadStoppedEvent(updated)
						);
					}
				);
			} catch (error) {
				this.logger.error(
					`Could not settle workload ${id} of lost machine ${machineId}: ${errorMessage(error)}`
				);
			}
		});
	}
}
