/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { fullJitterBackoffMilliseconds } from '../../../common/utils/concurrency/full-jitter-backoff.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { addMilliseconds } from '../../../common/utils/time.util';
import { TransactionCommitHooks } from '../../../infra/database/subscribers/transaction-commit-hooks.subscriber';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	NETWORKING_LIMITS,
	NETWORKING_RECONCILIATION,
} from '../../constants/networking.constants';
import { NetworkingEvents } from '../../constants/networking-events.constants';
import { ExposureReconciliation } from '../../entities/exposure-reconciliation.entity';
import { EXPOSURE_OBSERVED_STATE } from '../../enums/exposure-observed-state.enum';
import {
	enqueueUnmaterializedExposures,
	resumeMachineReconciliations,
	resumeWorkloadReconciliations,
	upsertExposureReconciliation,
} from '../../queries/exposure-reconciliation.query';
import { lockExposures } from '../../utils/network-lock.util';

export interface ExposureReconciliationClaim {
	exposureId: string;
	requestedGeneration: number;
	claimToken: string;
}

@Injectable()
export class ExposureReconciliationQueueService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly events: EventEmitter2,
		private readonly commitHooks: TransactionCommitHooks
	) {}

	async enqueue(
		manager: EntityManager,
		exposureId: string,
		requestedGeneration: number,
		preserveClaim = false
	): Promise<void> {
		await upsertExposureReconciliation(
			manager,
			exposureId,
			requestedGeneration,
			preserveClaim
		);
		this.requestReconciliation(manager);
	}

	async resumeMachine(
		manager: EntityManager,
		machineId: string
	): Promise<void> {
		await manager.flush();
		await resumeMachineReconciliations(manager, machineId);
		this.requestReconciliation(manager);
	}

	async resumeWorkload(
		manager: EntityManager,
		workloadId: string
	): Promise<void> {
		await resumeWorkloadReconciliations(manager, workloadId);
		this.requestReconciliation(manager);
	}

	private requestReconciliation(manager: EntityManager): void {
		this.commitHooks.runAfterCommit(manager, () => {
			this.events.emit(NetworkingEvents.EXPOSURE_RECONCILIATION_REQUESTED);
		});
	}

	async claim(): Promise<ExposureReconciliationClaim | null> {
		return this.entityManager.transactional(
			async (manager) => {
				const now = await databaseNow(manager);
				const work = await manager.findOne(
					ExposureReconciliation,
					{
						availableAt: { $lte: now },
						$or: [{ claimExpiresAt: null }, { claimExpiresAt: { $lte: now } }],
					},
					{
						lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE,
						orderBy: { availableAt: 'ASC', createdAt: 'ASC' },
					}
				);
				if (!work) return null;

				work.claimToken = randomUUID();
				work.claimExpiresAt = addMilliseconds(
					now,
					NETWORKING_RECONCILIATION.claimDurationMilliseconds
				);
				return {
					exposureId: work.exposureId,
					requestedGeneration: work.requestedGeneration,
					claimToken: work.claimToken,
				};
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	async complete(claim: ExposureReconciliationClaim): Promise<void> {
		await this.entityManager.nativeDelete(ExposureReconciliation, {
			exposureId: claim.exposureId,
			requestedGeneration: { $lte: claim.requestedGeneration },
			claimToken: claim.claimToken,
		});
	}

	async retry(
		claim: ExposureReconciliationClaim,
		error: unknown
	): Promise<void> {
		await this.entityManager.transactional(
			async (manager) => {
				const [exposure] = await lockExposures(manager, [claim.exposureId]);
				const work = await manager.findOne(
					ExposureReconciliation,
					{
						exposureId: claim.exposureId,
						claimToken: claim.claimToken,
					},
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				if (!work) return;
				const now = await databaseNow(manager);
				work.attempt += 1;
				const delay = fullJitterBackoffMilliseconds(work.attempt - 1, {
					baseMilliseconds:
						NETWORKING_RECONCILIATION.baseRetryDelayMilliseconds,
					capMilliseconds:
						NETWORKING_RECONCILIATION.maximumRetryDelayMilliseconds,
				});
				work.availableAt = addMilliseconds(now, delay);
				work.claimToken = null;
				work.claimExpiresAt = null;
				work.lastError = this.truncatedError(error);
				if (exposure) {
					exposure.observedState = EXPOSURE_OBSERVED_STATE.DEGRADED;
					exposure.lastError = work.lastError;
				}
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	async defer(
		claim: ExposureReconciliationClaim,
		availableAt: Date
	): Promise<void> {
		await this.entityManager.nativeUpdate(
			ExposureReconciliation,
			{
				exposureId: claim.exposureId,
				claimToken: claim.claimToken,
			},
			{
				availableAt,
				claimToken: null,
				claimExpiresAt: null,
				lastError: null,
				updatedAt: new Date(),
			}
		);
	}

	async enqueueUnmaterialized(): Promise<void> {
		await enqueueUnmaterializedExposures(this.entityManager);
	}

	private truncatedError(error: unknown): string {
		return errorMessage(error).slice(0, NETWORKING_LIMITS.maximumErrorLength);
	}
}
