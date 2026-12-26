/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { LOG_LINE_SEPARATOR } from '@snapflow/schemas/log/constants/log.constants';
import { LogStream } from '@snapflow/schemas/log/enums/log-stream.enum';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { NotificationEmitter } from '../../notification/gateways/notification-emitter.abstract';
import { OBJECT_CONTENT_TYPE } from '../../object-storage/constants/object-storage.constants';
import { ObjectStorageService } from '../../object-storage/services/object-storage.service';
import { API_LOG_CONTAINER, LOG_APPEND_LOCK } from '../constants/log.constants';
import { LogChunk } from '../entities/log-chunk.entity';
import { nextLogSequence } from '../queries/log-chunk.query';
import type { OrganizationLogSource } from '../types/log-source.types';
import { announceLogLines } from '../utils/log-appended.util';
import { encodeLogChunk } from '../utils/log-chunk-codec.util';
import { logChunkObjectKey } from '../utils/log-object-key.util';

@Injectable()
export class LogWriterService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly objectStorage: ObjectStorageService,
		private readonly locks: RedisLockProvider,
		private readonly notifications: NotificationEmitter
	) {}

	async append(
		source: OrganizationLogSource,
		lines: readonly string[],
		stream: LogStream = LogStream.SYSTEM
	): Promise<void> {
		const entries = lines.flatMap((line) => line.split(LOG_LINE_SEPARATOR));
		if (entries.length === 0) return;
		const lease = await this.locks.acquire(
			`${LOG_APPEND_LOCK.KEY_PREFIX}${source.kind}-${source.id}`,
			LOG_APPEND_LOCK.TTL_SECONDS,
			LOG_APPEND_LOCK.WAIT_MILLISECONDS
		);
		await this.locks.holding(lease, () =>
			this.storeChunk(source, entries, stream)
		);
		announceLogLines(this.notifications, source);
	}

	private async storeChunk(
		source: OrganizationLogSource,
		entries: readonly string[],
		stream: LogStream
	): Promise<void> {
		const manager = this.entityManager.fork();
		const seqFrom = await nextLogSequence(manager, source);
		const time = new Date();
		const records = entries.map((line, index) => ({
			seq: seqFrom + index,
			time: time.toISOString(),
			data: line + LOG_LINE_SEPARATOR,
		}));
		const seqTo = seqFrom + records.length - 1;
		const objectKey = logChunkObjectKey({
			source,
			container: API_LOG_CONTAINER,
			stream,
			seqFrom,
			seqTo,
		});
		const body = await encodeLogChunk(records);
		await this.objectStorage.putObject(
			objectKey,
			body,
			OBJECT_CONTENT_TYPE.LOG_CHUNK
		);
		scopedAbortSignal()?.throwIfAborted();
		await manager.insert(LogChunk, {
			sourceKind: source.kind,
			sourceId: source.id,
			container: API_LOG_CONTAINER,
			stream,
			seqFrom,
			seqTo,
			firstAt: time,
			lastAt: time,
			objectKey,
			bytes: body.byteLength,
			compressed: true,
		});
	}
}
