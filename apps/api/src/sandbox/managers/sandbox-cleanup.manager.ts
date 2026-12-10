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
import { SandboxEvents } from '../constants/sandbox-events.constants';
import { Sandbox } from '../entities/sandbox.entity';
import { SandboxDesiredState } from '../enums/sandbox-desired-state.enum';
import { SandboxState } from '../enums/sandbox-state.enum';
import { SandboxDestroyedEvent } from '../events/sandbox-destroyed.event';
import { SandboxRepository } from '../repositories/sandbox.repository';

const STALE_SANDBOX = {
	RETENTION_DAYS: 7,
	BATCH_SIZE: 500,
	MAXIMUM_BATCHES: 20,
	RETIRE_BATCH_SIZE: 100,
} as const;

const SANDBOX_REFERENCES = [
	'sandbox_placement',
	'sandbox_exposure',
	'secret_delivery_event',
	'machine_spot_check',
	'placement_price',
	'sandbox_billable_usage',
	'abuse_case',
] as const;

const UNREFERENCED_SQL = SANDBOX_REFERENCES.map(
	(table) =>
		`NOT EXISTS (SELECT 1 FROM ${table} reference WHERE reference."sandboxId" = target.id)`
).join(' AND ');

const STALE_SQL = `target.state = ? AND target."desiredState" = ?
	AND target."updatedAt" < transaction_timestamp() - (? * interval '1 day')
	AND target."backupRegistryId" IS NULL
	AND ${UNREFERENCED_SQL}`;

@Injectable()
export class SandboxCleanupManager {
	private readonly logger = new Logger(SandboxCleanupManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxRepository: SandboxRepository,
		private readonly committedEvents: CommittedEventPublisher
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async cleanupStaleBuildFailedSandboxes(): Promise<void> {
		await this.cleanup(
			SandboxState.BUILD_FAILED,
			SandboxDesiredState.STARTED,
			'stale build failed sandboxes'
		);
	}

	@CreateRequestContext()
	async cleanupStaleErrorSandboxes(): Promise<void> {
		await this.cleanup(
			SandboxState.ERROR,
			SandboxDesiredState.DESTROYED,
			'stale error sandboxes'
		);
	}

	private async cleanup(
		state: SandboxState,
		desiredState: SandboxDesiredState,
		description: string
	): Promise<void> {
		const deleted = await pruneInBatches(this.entityManager, {
			entity: Sandbox,
			where: STALE_SQL,
			bindings: [state, desiredState, STALE_SANDBOX.RETENTION_DAYS],
			batchSize: STALE_SANDBOX.BATCH_SIZE,
			maximumBatches: STALE_SANDBOX.MAXIMUM_BATCHES,
		});
		const retired = await this.retire(state, desiredState);
		if (deleted + retired > 0) {
			this.logger.debug(
				`Deleted ${deleted} and retired ${retired} ${description}`
			);
		}
	}

	private async retire(
		state: SandboxState,
		desiredState: SandboxDesiredState
	): Promise<number> {
		const candidates = await this.entityManager.find(
			Sandbox,
			{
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
			this.sandboxRepository.updateWhere(id, {
				updateData: {
					state: SandboxState.DESTROYED,
					desiredState: SandboxDesiredState.DESTROYED,
				},
				whereCondition: { state, desiredState },
				assertLocked: (manager) => enqueueAbuseDestructionEvidence(manager, id),
			})
		);
		let retired = 0;
		for (const [index, result] of results.entries()) {
			if (result.status === 'fulfilled') {
				this.committedEvents.publish(
					SandboxEvents.DESTROYED,
					new SandboxDestroyedEvent(result.value)
				);
				retired += 1;
				continue;
			}
			this.logger.warn(
				`Failed to retire stale sandbox ${candidates[index].id}: ${errorMessage(result.reason)}`
			);
		}
		return retired;
	}
}
