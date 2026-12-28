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
import type { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { addMilliseconds, addSeconds } from '../../common/utils/time.util';
import { PRESIGNED_URL_LIFETIME_SECONDS } from '../../object-storage/constants/object-storage.constants';
import { ObjectStorageService } from '../../object-storage/services/object-storage.service';
import {
	LOG_OBJECT_KEY_PREFIX,
	LOG_ORPHAN_SWEEP,
	LOG_RETENTION,
} from '../constants/log.constants';
import { LogChunk } from '../entities/log-chunk.entity';
import { LogReservation } from '../entities/log-reservation.entity';

@Injectable()
export class LogDeletionService {
	constructor(private readonly objectStorage: ObjectStorageService) {}

	async deleteSources(
		manager: EntityManager,
		kind: LogSourceKind,
		sourceIds: readonly string[]
	): Promise<void> {
		if (sourceIds.length === 0) return;
		const where = { sourceKind: kind, sourceId: { $in: [...sourceIds] } };
		let chunks: Pick<LogChunk, 'id' | 'objectKey'>[];
		do {
			chunks = await manager.find(LogChunk, where, {
				fields: ['id', 'objectKey'],
				limit: LOG_RETENTION.BATCH_SIZE,
				disableIdentityMap: true,
			});
			await this.objectStorage.deleteObjects(
				chunks.map(({ objectKey }) => objectKey)
			);
			await manager.nativeDelete(LogChunk, {
				id: { $in: chunks.map(({ id }) => id) },
			});
		} while (chunks.length === LOG_RETENTION.BATCH_SIZE);
	}

	async deleteExpiredReservations(
		manager: EntityManager,
		now: Date
	): Promise<number> {
		return manager.nativeDelete(LogReservation, { expiresAt: { $lte: now } });
	}

	async deleteUnindexed(manager: EntityManager, now: Date): Promise<number> {
		const uploadedBefore = addMilliseconds(
			addSeconds(now, -PRESIGNED_URL_LIFETIME_SECONDS.LOG_CHUNK),
			-LOG_ORPHAN_SWEEP.GRACE_MILLISECONDS
		);
		let deleted = 0;
		for await (const objects of this.objectStorage.listObjectPages(
			`${LOG_OBJECT_KEY_PREFIX}/`
		)) {
			scopedAbortSignal()?.throwIfAborted();
			const candidates = objects
				.filter(({ lastModified }) => lastModified < uploadedBefore)
				.map(({ key }) => key);
			if (candidates.length === 0) continue;
			const indexed = await manager.find(
				LogChunk,
				{ objectKey: { $in: candidates } },
				{ fields: ['objectKey'], disableIdentityMap: true }
			);
			const indexedKeys = new Set(indexed.map(({ objectKey }) => objectKey));
			const unindexed = candidates.filter((key) => !indexedKeys.has(key));
			await this.objectStorage.deleteObjects(unindexed);
			deleted += unindexed.length;
		}
		return deleted;
	}
}
