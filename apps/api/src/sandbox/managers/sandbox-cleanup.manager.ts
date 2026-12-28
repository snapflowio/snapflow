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
import { MILLISECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { addMilliseconds } from '../../common/utils/time.util';
import { CommittedEventPublisher } from '../../infra/database/services/committed-event-publisher.service';
import { pruneInBatches } from '../../infra/database/utils/batched-prune.util';
import { enqueueAbuseDestructionEvidence } from '../../notification/utils/notice-outbox.util';
import { WorkloadEvents } from '../../workload/constants/workload-events.constants';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { WorkloadDestroyedEvent } from '../../workload/events/workload-destroyed.event';
import { WorkloadRepository } from '../../workload/repositories/workload.repository';
import { SshAccess } from '../entities/ssh-access.entity';

const STALE_SANDBOX = {
	RETENTION_DAYS: 7,
	BATCH_SIZE: 500,
	MAXIMUM_BATCHES: 20,
	RETIRE_BATCH_SIZE: 100,
} as const;

const WORKLOAD_REFERENCES = [
	['workload_placement', 'workloadId'],
	['exposure', 'workloadId'],
	['secret_delivery_event', 'workloadId'],
	['machine_spot_check', 'workloadId'],
	['placement_price', 'workloadId'],
	['workload_billable_usage', 'workloadId'],
	['abuse_case', 'workloadId'],
	['workload_secret_binding', 'workloadId'],
] as const;

const UNREFERENCED_SQL = WORKLOAD_REFERENCES.map(
	([table, column]) =>
		`NOT EXISTS (SELECT 1 FROM ${table} reference WHERE reference."${column}" = target.id)`
).join(' AND ');

const STALE_SQL = `target."ownerKind" = ? AND target.state = ? AND target."desiredState" = ?
	AND target."updatedAt" < transaction_timestamp() - (? * interval '1 day')
	AND target."backupRegistryId" IS NULL
	AND ${UNREFERENCED_SQL}`;

type StaleWorkload = Pick<Workload, 'state' | 'desiredState'>;

type RetiredWorkload = StaleWorkload & Partial<Pick<Workload, 'ownerKind'>>;

@Injectable()
export class SandboxCleanupManager {
	private readonly logger = new Logger(SandboxCleanupManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloadRepository: WorkloadRepository,
		private readonly committedEvents: CommittedEventPublisher
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async cleanupStaleBuildFailedSandboxes(): Promise<void> {
		const stale = {
			state: WorkloadState.BUILD_FAILED,
			desiredState: WorkloadDesiredState.STARTED,
		};
		const deleted = await this.deleteSandboxes(stale);
		const retired = await this.retire({
			...stale,
			ownerKind: WorkloadOwnerKind.SANDBOX,
		});
		this.report(deleted, retired, 'stale build failed sandboxes');
	}

	@CreateRequestContext()
	async cleanupStaleErrorWorkloads(): Promise<void> {
		const stale = {
			state: WorkloadState.ERROR,
			desiredState: WorkloadDesiredState.DESTROYED,
		};
		const deleted = await this.deleteSandboxes(stale);
		const retired = await this.retire(stale);
		this.report(deleted, retired, 'stale error workloads');
	}

	@CreateRequestContext()
	async pruneExpiredSshAccess(): Promise<void> {
		await pruneInBatches(this.entityManager, {
			entity: SshAccess,
			where: 'target."expiresAt" < now()',
			bindings: [],
			batchSize: STALE_SANDBOX.BATCH_SIZE,
			maximumBatches: STALE_SANDBOX.MAXIMUM_BATCHES,
		});
	}

	private report(deleted: number, retired: number, description: string): void {
		if (deleted + retired === 0) return;
		this.logger.debug(
			`Deleted ${deleted} and retired ${retired} ${description}`
		);
	}

	private deleteSandboxes({
		state,
		desiredState,
	}: StaleWorkload): Promise<number> {
		return pruneInBatches(this.entityManager, {
			entity: Workload,
			where: STALE_SQL,
			bindings: [
				WorkloadOwnerKind.SANDBOX,
				state,
				desiredState,
				STALE_SANDBOX.RETENTION_DAYS,
			],
			batchSize: STALE_SANDBOX.BATCH_SIZE,
			maximumBatches: STALE_SANDBOX.MAXIMUM_BATCHES,
		});
	}

	private async retire({
		state,
		desiredState,
		...owner
	}: RetiredWorkload): Promise<number> {
		const candidates = await this.entityManager.find(
			Workload,
			{
				...owner,
				state,
				desiredState,
				updatedAt: {
					$lt: addMilliseconds(
						new Date(),
						-STALE_SANDBOX.RETENTION_DAYS * MILLISECONDS_PER_DAY
					),
				},
			},
			{
				fields: ['id'],
				orderBy: { updatedAt: 'asc' },
				limit: STALE_SANDBOX.RETIRE_BATCH_SIZE,
			}
		);
		const results = await settleSequentially(candidates, ({ id }) =>
			this.workloadRepository.updateWhere(id, {
				updateData: {
					state: WorkloadState.DESTROYED,
					desiredState: WorkloadDesiredState.DESTROYED,
				},
				whereCondition: { state, desiredState },
				assertLocked: (manager) => enqueueAbuseDestructionEvidence(manager, id),
			})
		);
		let retired = 0;
		for (const [index, result] of results.entries()) {
			if (result.status === 'fulfilled') {
				this.committedEvents.publish(
					WorkloadEvents.DESTROYED,
					new WorkloadDestroyedEvent(result.value)
				);
				retired += 1;
				continue;
			}
			this.logger.warn(
				`Failed to retire stale workload ${candidates[index].id}: ${errorMessage(result.reason)}`
			);
		}
		return retired;
	}
}
