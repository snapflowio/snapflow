/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { CommittedEventPublisher } from '../../../infra/database/services/committed-event-publisher.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import type { GetMachineParams } from '../../../machine/types/machine-scheduling.types';
import {
	computeExcluding,
	wholeMachineGateSql,
	workloadGateSql,
} from '../../../marketplace/queries/machine-eligibility.query';
import { enqueueWorkloadStoppedNotice } from '../../../notification/utils/workload-notice-outbox.util';
import {
	machineFitsGate,
	PREEMPTION_VICTIMS_SQL,
} from '../../../placement/queries/interruptible-preemption.query';
import { admittedShape } from '../../../placement/queries/machine-candidates.query';
import { isInterruptiblePlacement } from '../../../placement/utils/workload-placement.util';
import { sandboxPreemptedWebhook } from '../../../webhook/utils/domain-webhook.util';
import { publishWebhook } from '../../../webhook/utils/webhook-publish.util';
import { SERVICE_OWNER_KINDS } from '../../constants/workload.constants';
import { WorkloadEvents } from '../../constants/workload-events.constants';
import { GRACEFUL_STOP } from '../../constants/workload-stop.constants';
import type { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../enums/workload-owner-kind.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadStopCause } from '../../enums/workload-stop-cause.enum';
import { WorkloadStoppedEvent } from '../../events/workload-stopped.event';
import { WorkloadRepository } from '../../repositories/workload.repository';
import type { WorkloadStopIntent } from '../../types/workload-stop.types';
import { STOPPED_RUNTIME_INTENT } from '../../utils/runtime/workload-runtime-intent.util';

type Victim = Pick<
	Workload,
	'id' | 'organizationId' | 'name' | 'ownerKind' | 'ownerId'
>;

type PreemptionCause =
	| WorkloadStopCause.PREEMPTED
	| WorkloadStopCause.HOST_STOPPED_GPU;

@Injectable()
export class InterruptiblePreemptionService {
	constructor(
		private readonly workloads: WorkloadRepository,
		private readonly committedEvents: CommittedEventPublisher
	) {}

	async makeRoom(
		manager: EntityManager,
		machineId: string,
		params: GetMachineParams
	): Promise<boolean> {
		if (isInterruptiblePlacement(params.placement)) return true;
		if (await this.fits(manager, machineId, params, [])) return true;
		if (params.ownerKind === WorkloadOwnerKind.SPOT_CHECK) return false;
		const candidates = await manager.execute<Victim[]>(PREEMPTION_VICTIMS_SQL, [
			machineId,
			WorkloadState.STARTED,
			WorkloadDesiredState.STARTED,
		]);
		const victims: Victim[] = [];
		for (const candidate of candidates) {
			victims.push(candidate);
			if (!(await this.fits(manager, machineId, params, victims))) continue;
			await this.preempt(
				manager,
				machineId,
				await this.neededVictims(manager, machineId, params, victims),
				WorkloadStopCause.PREEMPTED
			);
			return true;
		}
		return false;
	}

	private async neededVictims(
		manager: EntityManager,
		machineId: string,
		params: GetMachineParams,
		victims: readonly Victim[]
	): Promise<readonly Victim[]> {
		let needed = victims;
		for (const victim of victims.slice(0, -1)) {
			const others = needed.filter((other) => other !== victim);
			if (await this.fits(manager, machineId, params, others)) needed = others;
		}
		return needed;
	}

	private async fits(
		manager: EntityManager,
		machineId: string,
		params: GetMachineParams,
		victims: readonly Victim[]
	): Promise<boolean> {
		const shape = admittedShape(params);
		const compute = computeExcluding(victims.map(({ id }) => id));
		const gate = params.placement.wholeMachine
			? wholeMachineGateSql(shape, compute)
			: workloadGateSql({ ...params, shape, interruptible: false }, compute);
		return machineFitsGate(manager, gate, machineId);
	}

	async preempt(
		manager: EntityManager,
		machineId: string,
		victims: readonly Victim[],
		cause: PreemptionCause
	): Promise<void> {
		const serviceStop: WorkloadStopIntent = { ...GRACEFUL_STOP, cause };
		const preemptedAt = await databaseNow(manager);
		for (const victim of victims) {
			const ofService = SERVICE_OWNER_KINDS.includes(victim.ownerKind);
			const stopping = await this.workloads.updateWhere(victim.id, {
				updateData: {
					state: WorkloadState.STOPPING,
					desiredState: WorkloadDesiredState.STOPPED,
					pending: true,
					preemptedAt,
					stopRequest: ofService ? serviceStop : GRACEFUL_STOP,
				},
				whereCondition: { machineId, state: WorkloadState.STARTED },
				runtimeIntent: STOPPED_RUNTIME_INTENT,
			});
			this.committedEvents.publish(
				WorkloadEvents.STOPPED,
				new WorkloadStoppedEvent(stopping)
			);
			if (victim.ownerKind === WorkloadOwnerKind.SANDBOX) {
				await publishWebhook(
					manager,
					sandboxPreemptedWebhook(victim, machineId, preemptedAt, cause)
				);
			}
			if (ofService || cause === WorkloadStopCause.HOST_STOPPED_GPU) {
				await enqueueWorkloadStoppedNotice(manager, {
					workload: victim,
					occurrence: preemptedAt.toISOString(),
					cause,
				});
			}
		}
	}
}
