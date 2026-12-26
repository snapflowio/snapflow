/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { mapSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { CommittedEventPublisher } from '../../infra/database/services/committed-event-publisher.service';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { Machine } from '../../machine/entities/machine.entity';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { BackupState } from '../../volume/enums/backup-state.enum';
import {
	ARCHIVE_AFTER_MACHINE_OFFLINE_MINUTES,
	MACHINE_UNAVAILABLE_GRACE_MINUTES,
	SERVICE_OWNER_KINDS,
	WORKLOAD_WORKER_LIMITS,
} from '../constants/workload.constants';
import { WorkloadEvents } from '../constants/workload-events.constants';
import { START_ORIGIN_DESIRED_STATES } from '../constants/workload-state-machine.constants';
import { Workload } from '../entities/workload.entity';
import { WorkloadDesiredState } from '../enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../enums/workload-owner-kind.enum';
import { WorkloadState } from '../enums/workload-state.enum';
import { WorkloadArchivedEvent } from '../events/workload-archived.event';
import {
	OFFLINE_MACHINE_ARCHIVE_CANDIDATES_SQL,
	OFFLINE_MACHINE_UNAVAILABLE_CANDIDATES_SQL,
	PREEMPTED_ARCHIVE_CANDIDATES_SQL,
} from '../queries/workload-lifecycle-policy.query';
import { WorkloadRepository } from '../repositories/workload.repository';
import { WorkloadStartWaitService } from '../services/lifecycle/workload-start-wait.service';
import { hydrateWorkloads } from '../utils/hydrate-workloads.util';
import { getStateChangeLockKey } from '../utils/lock-key.util';
import { STOPPED_RUNTIME_INTENT } from '../utils/runtime/workload-runtime-intent.util';
import { abandonedBackup } from '../utils/state/abandoned-backup.util';
import {
	BULK_STOPPABLE_WORKLOADS,
	bulkStopGuard,
	deletePolicy,
	type LifecyclePolicyChange,
	stopPolicy,
} from '../utils/state/workload-stop-policy.util';

const WORKLOAD_LOCK_TTL_SECONDS = 30;
const OUT_OF_FUNDS_REASON =
	'The team ran out of funds before it could start. It starts again after a top-up.';
const WORKLOAD_ID_ORDER = { id: 'ASC' } as const;

export type LifecyclePolicySelector<Row extends { id: string }> = (
	workload: Workload,
	row: Row
) => LifecyclePolicyChange;

function fundsStopPolicy(workload: Workload): LifecyclePolicyChange {
	const policy = stopPolicy();
	return workload.desiredState !== WorkloadDesiredState.STARTED
		? policy
		: {
				...policy,
				updateData: { ...policy.updateData, fundsStoppedAt: new Date() },
			};
}

function endRestartsPolicy(workload: Workload): LifecyclePolicyChange {
	const policy = fundsStopPolicy(workload);
	return {
		...policy,
		updateData: {
			...policy.updateData,
			pending: false,
			...abandonedBackup(workload),
		},
		runtimeIntent: STOPPED_RUNTIME_INTENT,
	};
}

function outOfFundsPolicy(workload: Workload): LifecyclePolicyChange {
	if (workload.awaitsAutomaticRestart()) return endRestartsPolicy(workload);
	return workload.state === WorkloadState.STOPPED
		? archivePolicy()
		: fundsStopPolicy(workload);
}

function machineUnavailablePolicy(): LifecyclePolicyChange {
	return { updateData: { state: WorkloadState.MACHINE_UNAVAILABLE } };
}

export function archivePolicy(): LifecyclePolicyChange {
	return {
		updateData: { desiredState: WorkloadDesiredState.ARCHIVED },
		publish: (events, updated) =>
			events.publish(
				WorkloadEvents.ARCHIVED,
				new WorkloadArchivedEvent(updated)
			),
	};
}

@Injectable()
export class WorkloadIdlePolicyManager {
	private readonly logger = new Logger(WorkloadIdlePolicyManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloadRepository: WorkloadRepository,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly startWaits: WorkloadStartWaitService,
		private readonly committedEvents: CommittedEventPublisher
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async preemptedArchiveCheck(): Promise<void> {
		await this.applyLifecyclePolicy(
			PREEMPTED_ARCHIVE_CANDIDATES_SQL,
			[
				WorkloadOwnerKind.SANDBOX,
				WorkloadState.STOPPED,
				WorkloadDesiredState.STOPPED,
				BackupState.COMPLETED,
				MachineState.READY,
				WORKLOAD_WORKER_LIMITS.lifecycleBatchSize,
			],
			archivePolicy
		);
	}

	@CreateRequestContext()
	async offlineMachineArchiveCheck(): Promise<void> {
		await this.applyLifecyclePolicy(
			OFFLINE_MACHINE_UNAVAILABLE_CANDIDATES_SQL,
			[
				WorkloadState.STARTED,
				WorkloadDesiredState.STARTED,
				MachineState.READY,
				MACHINE_UNAVAILABLE_GRACE_MINUTES,
				WORKLOAD_WORKER_LIMITS.lifecycleBatchSize,
			],
			machineUnavailablePolicy
		);
		await this.applyLifecyclePolicy(
			OFFLINE_MACHINE_ARCHIVE_CANDIDATES_SQL,
			[
				WorkloadOwnerKind.SANDBOX,
				WorkloadState.STOPPED,
				WorkloadDesiredState.STOPPED,
				BackupState.COMPLETED,
				ARCHIVE_AFTER_MACHINE_OFFLINE_MINUTES,
				WORKLOAD_WORKER_LIMITS.lifecycleBatchSize,
			],
			archivePolicy
		);
	}

	async stopAndArchiveRented(organizationId: string): Promise<void> {
		await this.withdrawStarts(organizationId);
		const workloads = await this.entityManager.find(
			Workload,
			{
				organizationId,
				$or: [
					...BULK_STOPPABLE_WORKLOADS,
					{
						ownerKind: WorkloadOwnerKind.SANDBOX,
						state: WorkloadState.STOPPED,
						pending: false,
						desiredState: { $ne: WorkloadDesiredState.DESTROYED },
					},
				],
			},
			{ orderBy: WORKLOAD_ID_ORDER }
		);
		const readyMachineIds = await this.readyMachineIds(workloads);
		await this.applyToAll(
			workloads.filter(
				(workload) =>
					workload.state !== WorkloadState.STOPPED ||
					workload.awaitsAutomaticRestart() ||
					workload.backupState === BackupState.COMPLETED ||
					(workload.machineId !== null &&
						readyMachineIds.has(workload.machineId))
			),
			outOfFundsPolicy
		);
	}

	async stopApiKeyWorkloads(apiKeyId: string): Promise<number> {
		const workloads = await this.entityManager.find(
			Workload,
			{
				apiKeyId,
				ownerKind: WorkloadOwnerKind.SANDBOX,
				pending: false,
				state: WorkloadState.STARTED,
				desiredState: WorkloadDesiredState.STARTED,
			},
			{ orderBy: WORKLOAD_ID_ORDER }
		);
		return this.applyToAll(workloads, () => stopPolicy());
	}

	async releaseStoppedRentedDisks(
		organizationId: string,
		heldVolumeIds: ReadonlySet<string>
	): Promise<void> {
		const stopped = await this.entityManager.find(
			Workload,
			{
				organizationId,
				pending: false,
				desiredState: { $ne: WorkloadDesiredState.DESTROYED },
				$or: [
					{
						ownerKind: { $in: [...SERVICE_OWNER_KINDS] },
						state: { $in: [WorkloadState.STOPPED, WorkloadState.ERROR] },
					},
					{
						ownerKind: WorkloadOwnerKind.SANDBOX,
						state: WorkloadState.ERROR,
						$or: [
							{ desiredState: { $ne: WorkloadDesiredState.ARCHIVED } },
							{ backupState: { $ne: BackupState.COMPLETED } },
						],
					},
				],
			},
			{ orderBy: WORKLOAD_ID_ORDER }
		);
		await this.applyToAll(
			stopped.filter(
				(workload) =>
					!workload.volumes.some(({ volumeId }) => heldVolumeIds.has(volumeId))
			),
			(workload) =>
				workload.ownerKind === WorkloadOwnerKind.SANDBOX &&
				workload.backupState === BackupState.COMPLETED
					? archivePolicy()
					: deletePolicy(workload)
		);
	}

	async deleteArchives(workloadIds: readonly string[]): Promise<void> {
		const archived = await this.entityManager.find(
			Workload,
			{
				id: { $in: [...workloadIds] },
				pending: false,
				state: WorkloadState.ARCHIVED,
				desiredState: { $ne: WorkloadDesiredState.DESTROYED },
			},
			{ orderBy: WORKLOAD_ID_ORDER }
		);
		await this.applyToAll(archived, deletePolicy);
	}

	async applyLifecyclePolicy<Row extends { id: string }>(
		selection: string,
		bindings: unknown[],
		policyFor: LifecyclePolicySelector<Row>
	): Promise<void> {
		const rows = await this.entityManager.execute<Row[]>(selection, bindings);
		const rowById = new Map(rows.map((row) => [row.id, row]));
		const workloads = await hydrateWorkloads(this.entityManager, rows);
		await mapSequentially(workloads, (workload) => {
			const row = rowById.get(workload.id);
			return row
				? this.applyPolicyToWorkload(workload, policyFor(workload, row))
				: Promise.resolve(false);
		});
	}

	private async readyMachineIds(
		workloads: readonly Workload[]
	): Promise<ReadonlySet<string>> {
		const machineIds = [
			...new Set(
				workloads.flatMap(({ machineId }) => (machineId ? [machineId] : []))
			),
		];
		if (machineIds.length === 0) return new Set();
		const machines = await this.entityManager.find(
			Machine,
			{ id: { $in: machineIds }, state: MachineState.READY },
			{ fields: ['id'] }
		);
		return new Set(machines.map(({ id }) => id));
	}

	private async withdrawStarts(organizationId: string): Promise<void> {
		const workloads = await this.entityManager.find(
			Workload,
			{
				organizationId,
				pending: true,
				desiredState: WorkloadDesiredState.STARTED,
				state: { $in: [...START_ORIGIN_DESIRED_STATES.keys()] },
			},
			{ orderBy: WORKLOAD_ID_ORDER }
		);
		await mapSequentially(workloads, (workload) =>
			this.startWaits.withdraw(workload, {
				errorReason: OUT_OF_FUNDS_REASON,
				fundsStoppedAt: new Date(),
			})
		);
	}

	private async applyToAll(
		workloads: readonly Workload[],
		policyFor: (workload: Workload) => LifecyclePolicyChange
	): Promise<number> {
		const results = await mapSequentially(workloads, (workload) =>
			this.applyPolicyToWorkload(workload, policyFor(workload))
		);
		return results.filter(Boolean).length;
	}

	private async applyPolicyToWorkload(
		workload: Workload,
		policy: LifecyclePolicyChange
	): Promise<boolean> {
		try {
			const updated = await this.redisLockProvider.runExclusive(
				getStateChangeLockKey(workload.id),
				WORKLOAD_LOCK_TTL_SECONDS,
				() =>
					this.workloadRepository.updateWhere(workload.id, {
						updateData: policy.updateData,
						whereCondition: bulkStopGuard(workload),
						assertLocked: policy.persistRelated,
						runtimeIntent: policy.runtimeIntent,
					})
			);
			if (!updated) return false;
			policy.publish?.(this.committedEvents, updated);
			return true;
		} catch (error) {
			this.logger.error(
				`Lifecycle policy failed for workload ${workload.id}: ${errorMessage(error)}`
			);
			return false;
		}
	}
}
