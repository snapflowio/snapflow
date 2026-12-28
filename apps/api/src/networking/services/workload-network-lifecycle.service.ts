/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RequestContext, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { errorMessage, errorStack } from '../../common/utils/error/error.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { WorkloadEvents } from '../../workload/constants/workload-events.constants';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadDesiredStateUpdatedEvent } from '../../workload/events/workload-desired-state-updated.event';
import { WorkloadMachineUpdatedEvent } from '../../workload/events/workload-machine-updated.event';
import { EXPOSURE_BACKEND_STATE } from '../enums/exposure-backend-state.enum';
import { EXPOSURE_DESIRED_STATE } from '../enums/exposure-desired-state.enum';
import { EXPOSURE_OBSERVED_STATE } from '../enums/exposure-observed-state.enum';
import { destroyedWorkloadsWithLiveExposures } from '../queries/destroyed-workload-exposure.query';
import {
	lockExposureNetwork,
	lockExposuresWhere,
} from '../utils/network-lock.util';
import { ExposureReconciliationQueueService } from './exposure/exposure-reconciliation-queue.service';
import { MachineBindingTargetService } from './machine-tunnel/machine-binding-target.service';
import { NetworkControlVersionService } from './network-control-version.service';

const DESTROYED_SANDBOX_NETWORK_BATCH_SIZE = 100;

@Injectable()
export class WorkloadNetworkLifecycleService {
	private readonly logger = new Logger(WorkloadNetworkLifecycleService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly versions: NetworkControlVersionService,
		private readonly exposureQueue: ExposureReconciliationQueueService,
		private readonly bindingTargets: MachineBindingTargetService
	) {}

	@OnEvent(WorkloadEvents.DESIRED_STATE_UPDATED)
	@IsolatedEntityManagerContext()
	async handleDesiredStateUpdate(
		event: WorkloadDesiredStateUpdatedEvent
	): Promise<void> {
		if (event.newDesiredState !== WorkloadDesiredState.DESTROYED) return;
		try {
			await this.release(event.workload.id);
		} catch (error) {
			this.logger.error(
				`Failed to release the network of destroyed sandbox ${event.workload.id}; the sweep retries it`,
				errorStack(error)
			);
		}
	}

	@OnEvent(WorkloadEvents.MACHINE_UPDATED)
	@IsolatedEntityManagerContext()
	async handleMachineUpdate(event: WorkloadMachineUpdatedEvent): Promise<void> {
		if (!event.newMachineId) return;
		try {
			await this.entityManager.transactional(
				(manager) =>
					this.exposureQueue.resumeWorkload(manager, event.workload.id),
				{ propagation: TransactionPropagation.REQUIRED }
			);
		} catch (error) {
			this.logger.error(
				`Failed to resume the routes of workload ${event.workload.id} after its placement; the reconciliation backoff retries them`,
				errorStack(error)
			);
		}
	}

	async releaseDestroyed(): Promise<void> {
		await RequestContext.create(this.entityManager, async () => {
			const workloadIds = await destroyedWorkloadsWithLiveExposures(
				this.entityManager,
				DESTROYED_SANDBOX_NETWORK_BATCH_SIZE
			);
			for (const workloadId of workloadIds) {
				try {
					await this.release(workloadId);
				} catch (error) {
					this.logger.warn(
						`Releasing the network of destroyed sandbox ${workloadId} failed: ${errorMessage(error)}`
					);
				}
			}
		});
	}

	private release(workloadId: string): Promise<void> {
		return this.entityManager.transactional(
			(manager) => this.releaseDestroyedWorkloadNetwork(manager, workloadId),
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private async releaseDestroyedWorkloadNetwork(
		manager: EntityManager,
		workloadId: string
	): Promise<void> {
		const generatedAt = await databaseNow(manager);
		const planned = await lockExposuresWhere(manager, {
			workloadId,
			desiredState: { $ne: EXPOSURE_DESIRED_STATE.DELETED },
		});
		const { exposures, backends } = await lockExposureNetwork(
			manager,
			planned.map(({ id }) => id)
		);
		for (const exposure of exposures) {
			if (exposure.desiredState !== EXPOSURE_DESIRED_STATE.DELETING) {
				exposure.desiredState = EXPOSURE_DESIRED_STATE.DELETING;
				exposure.observedState = EXPOSURE_OBSERVED_STATE.DELETING;
				exposure.deletionRequestedAt = generatedAt;
				exposure.systemRequestedUntil = null;
				exposure.targetReference = null;
				exposure.generation += 1;
				exposure.lastError = null;
			}
			await this.exposureQueue.enqueue(
				manager,
				exposure.id,
				exposure.generation
			);
		}
		if (backends.length === 0) return;
		for (const backend of backends) {
			backend.state = EXPOSURE_BACKEND_STATE.RELEASED;
			backend.drainingAt ??= generatedAt;
			backend.drainDeadline = null;
			backend.releasedAt = generatedAt;
		}
		await manager.flush();
		await this.bindingTargets.reviseOrRelease(
			manager,
			backends.map((backend) => backend.bindingId),
			generatedAt
		);
		await this.versions.bumpEdges(
			manager,
			backends.map((backend) => backend.edgeId),
			generatedAt
		);
		await this.versions.bumpMachines(
			manager,
			backends.map((backend) => backend.machineId),
			generatedAt
		);
	}
}
