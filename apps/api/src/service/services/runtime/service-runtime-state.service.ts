/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ServiceRuntimeState } from '@snapflow/schemas/service/enums/service-runtime-state.enum';
import {
	errorMessage,
	errorStack,
} from '../../../common/utils/error/error.util';
import { publishWebhook } from '../../../webhook/utils/webhook-publish.util';
import { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadObservedStatus } from '../../../workload/entities/workload-observed-status.entity';
import { WorkloadDesiredState } from '../../../workload/enums/workload-desired-state.enum';
import { SERVICE_RUNTIME_STATE_RECONCILIATION } from '../../constants/service.constants';
import { ServiceEvents } from '../../constants/service-events.constants';
import { Service } from '../../entities/service.entity';
import { ServiceReachability } from '../../entities/service-reachability.entity';
import { ServiceRollout } from '../../entities/service-rollout.entity';
import { ServiceRuntimeStateChangedEvent } from '../../events/service-runtime-state-changed.event';
import { changedRuntimeServiceIds } from '../../queries/service-runtime-state.query';
import { servingReplicas } from '../../utils/readiness/serving-replicas.util';
import { serviceOwner } from '../../utils/service-owner.util';
import {
	crashReason,
	RUNTIME_REPLICA_FIELDS,
	type RuntimeReplica,
	serviceRuntimeState,
} from '../../utils/service-runtime-state.util';
import { serviceRuntimeStateWebhook } from '../../utils/service-webhook.util';

const SERVING_STATES: ReadonlySet<ServiceRuntimeState> = new Set([
	ServiceRuntimeState.RUNNING,
	ServiceRuntimeState.UNREACHABLE,
	ServiceRuntimeState.DEGRADED,
]);

@Injectable()
export class ServiceRuntimeStateService {
	private readonly logger = new Logger(ServiceRuntimeStateService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly eventEmitter: EventEmitter2
	) {}

	async reconcile(): Promise<void> {
		const serviceIds = await changedRuntimeServiceIds(
			this.entityManager.fork(),
			{
				overlapSeconds: SERVICE_RUNTIME_STATE_RECONCILIATION.OVERLAP_SECONDS,
				limit: SERVICE_RUNTIME_STATE_RECONCILIATION.BATCH_SIZE,
			}
		);
		for (const serviceId of serviceIds) {
			try {
				await this.project(serviceId);
			} catch (error) {
				this.logger.error(
					`Could not update the runtime state of service ${serviceId}: ${errorMessage(error)}`,
					errorStack(error)
				);
			}
		}
	}

	project(
		serviceId: string,
		prepare?: (manager: EntityManager) => Promise<void>
	): Promise<void> {
		return this.entityManager.fork().transactional(async (manager) => {
			const service = await manager.findOne(
				Service,
				{ id: serviceId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!service) return;
			await prepare?.(manager);
			await manager.nativeUpdate(
				Service,
				{ id: serviceId },
				{ runtimeStateCheckedAt: new Date() }
			);
			const previousState = service.runtimeState;
			const serving = servingReplicas(
				await this.replicas(manager, serviceId),
				await manager.findOne(ServiceRollout, { serviceId })
			);
			const reachability = await manager.findOne(ServiceReachability, {
				serviceId,
			});
			const runtimeState = serviceRuntimeState(
				serving,
				!reachability?.unreachableSince
			);
			if (reachability && !SERVING_STATES.has(runtimeState)) {
				manager.remove(reachability);
				await manager.flush();
			}
			if (runtimeState === previousState) return;
			service.runtimeState = runtimeState;
			await manager.flush();
			const webhook = serviceRuntimeStateWebhook(service);
			if (webhook) await publishWebhook(manager, webhook);
			await this.eventEmitter.emitAsync(
				ServiceEvents.RUNTIME_STATE_CHANGED,
				new ServiceRuntimeStateChangedEvent(
					manager,
					service,
					previousState,
					runtimeState === ServiceRuntimeState.CRASHED
						? crashReason(serving)
						: null
				)
			);
		});
	}

	private async replicas(
		manager: EntityManager,
		serviceId: string
	): Promise<RuntimeReplica[]> {
		const workloads = await manager.find(
			Workload,
			{
				...serviceOwner(serviceId),
				desiredState: { $ne: WorkloadDesiredState.DESTROYED },
			},
			{ fields: RUNTIME_REPLICA_FIELDS }
		);
		const observed = await manager.find(
			WorkloadObservedStatus,
			{ workloadId: { $in: workloads.map(({ id }) => id) } },
			{ fields: ['workloadId', 'containers'] }
		);
		const containers = new Map(
			observed.map((status) => [status.workloadId, status.containers])
		);
		return workloads.map((workload) => ({
			id: workload.id,
			workload,
			containers: containers.get(workload.id) ?? [],
		}));
	}
}
