/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { addDays } from '../../common/utils/time.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { LOG_RETENTION } from '../../log/constants/log.constants';
import { LogChunk } from '../../log/entities/log-chunk.entity';
import { deletedWorkloadLogSources } from '../../log/queries/deleted-log-source.query';
import { LogDeletionService } from '../../log/services/log-deletion.service';
import { ObjectStorageService } from '../../object-storage/services/object-storage.service';

@Injectable()
export class LogRetentionService {
	private readonly logger = new Logger(LogRetentionService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly objectStorage: ObjectStorageService,
		private readonly config: TypedConfigService,
		private readonly deletion: LogDeletionService
	) {}

	async prune(): Promise<void> {
		const manager = this.entityManager.fork();
		const cutoff = addDays(
			await databaseNow(manager),
			-this.config.get('logs.retentionDays')
		);
		await this.pruneDeletedWorkloads(manager, cutoff);
		let deleted = 0;
		let expired: Pick<LogChunk, 'id' | 'objectKey'>[];
		do {
			scopedAbortSignal()?.throwIfAborted();
			expired = await manager.find(
				LogChunk,
				{ createdAt: { $lt: cutoff } },
				{
					fields: ['id', 'objectKey'],
					orderBy: { createdAt: 'asc' },
					limit: LOG_RETENTION.BATCH_SIZE,
				}
			);
			await this.objectStorage.deleteObjects(
				expired.map(({ objectKey }) => objectKey)
			);
			deleted += await manager.nativeDelete(LogChunk, {
				id: { $in: expired.map(({ id }) => id) },
			});
			manager.clear();
		} while (expired.length === LOG_RETENTION.BATCH_SIZE);
		if (deleted > 0) {
			this.logger.log(`Pruned ${deleted} expired log chunks`);
		}
	}

	private async pruneDeletedWorkloads(
		manager: EntityManager,
		destroyedSince: Date
	): Promise<void> {
		let pruned = 0;
		let workloadIds: string[];
		do {
			scopedAbortSignal()?.throwIfAborted();
			workloadIds = await deletedWorkloadLogSources(manager, {
				destroyedSince,
				limit: LOG_RETENTION.DELETED_WORKLOADS_BATCH_SIZE,
			});
			await this.deletion.deleteSources(
				manager,
				LogSourceKind.WORKLOAD,
				workloadIds
			);
			manager.clear();
			pruned += workloadIds.length;
		} while (workloadIds.length === LOG_RETENTION.DELETED_WORKLOADS_BATCH_SIZE);
		if (pruned > 0) {
			this.logger.log(`Deleted the logs of ${pruned} deleted workloads`);
		}
	}
}
