/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { NotificationEmitter } from '../../notification/gateways/notification-emitter.abstract';
import {
	OBJECT_CONTENT_TYPE,
	PRESIGNED_URL_LIFETIME_SECONDS,
} from '../../object-storage/constants/object-storage.constants';
import { ObjectStorageService } from '../../object-storage/services/object-storage.service';
import type {
	LogChunkIndex,
	LogChunkIndexRequest,
	LogChunkRange,
	LogChunkTargets,
	LogChunkTargetsRequest,
} from '../dto/machine-log-chunk.dto';
import { LogChunk } from '../entities/log-chunk.entity';
import { LogReservation } from '../entities/log-reservation.entity';
import { LogErrorCode } from '../enums/log-error-code.enum';
import type { AuthorizedLogSource } from '../types/log-source.types';
import { announceLogLines } from '../utils/log-appended.util';
import { logChunkObjectKey } from '../utils/log-object-key.util';
import { LogBudgetService } from './log-budget.service';
import { LogObjectStoreService } from './log-object-store.service';
import { MachineLogSourceService } from './machine-log-source.service';

const LOG_CHUNK_UNIQUE_COLUMNS = [
	'sourceKind',
	'sourceId',
	'container',
	'stream',
	'seqFrom',
] as const;

@Injectable()
export class MachineLogIngestService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly objectStorage: ObjectStorageService,
		private readonly objects: LogObjectStoreService,
		private readonly sources: MachineLogSourceService,
		private readonly budget: LogBudgetService,
		private readonly notifications: NotificationEmitter
	) {}

	async targets(
		machineId: string,
		request: LogChunkTargetsRequest
	): Promise<LogChunkTargets> {
		const sources = await this.sources.authorize(
			machineId,
			request.chunks.map(({ range }) => range)
		);
		const keys = request.chunks.map(({ range }, index) =>
			objectKeyOf(range, sources[index])
		);
		await this.budget.reserve(
			machineId,
			request.chunks.map(({ bytes }, index) => ({
				source: sources[index],
				objectKey: keys[index],
				bytes,
			}))
		);
		const targets = await Promise.all(
			request.chunks.map(async ({ bytes }, index) => {
				const objectKey = keys[index];
				return {
					objectKey,
					contentType: OBJECT_CONTENT_TYPE.LOG_CHUNK,
					uploadUrl: await this.objectStorage.createUpload(
						objectKey,
						OBJECT_CONTENT_TYPE.LOG_CHUNK,
						PRESIGNED_URL_LIFETIME_SECONDS.LOG_CHUNK,
						bytes
					),
				};
			})
		);
		return { targets };
	}

	async index(machineId: string, request: LogChunkIndexRequest): Promise<void> {
		const sources = await this.sources.authorize(
			machineId,
			request.chunks.map(({ range }) => range)
		);
		const keys = request.chunks.map(({ range }, index) =>
			objectKeyOf(range, sources[index])
		);
		const storedBytes = await Promise.all(
			keys.map((key) => this.objects.storedBytes(key))
		);
		const missing = keys.find(
			(_key, index) => storedBytes[index] !== request.chunks[index].bytes
		);
		if (missing) {
			throw new ConflictException(
				apiError(
					LogErrorCode.CHUNK_NOT_UPLOADED,
					`Log chunk ${missing} was not uploaded with the reported size. Upload it to its target and index it again.`
				)
			);
		}
		await this.entityManager.fork().transactional(async (manager) => {
			await manager
				.createQueryBuilder(LogChunk)
				.insert(
					request.chunks.map((chunk, index) =>
						toLogChunkRow(chunk, sources[index])
					)
				)
				.onConflict([...LOG_CHUNK_UNIQUE_COLUMNS])
				.ignore()
				.execute();
			await manager.nativeDelete(LogReservation, { objectKey: { $in: keys } });
		});
		this.announce(sources);
	}

	private announce(sources: readonly AuthorizedLogSource[]): void {
		const announced = new Map(sources.map((source) => [source.id, source]));
		for (const source of announced.values()) {
			if (source.organizationId) announceLogLines(this.notifications, source);
		}
	}
}

function objectKeyOf(
	range: LogChunkRange,
	source: AuthorizedLogSource
): string {
	return logChunkObjectKey({
		source,
		container: range.container,
		stream: range.stream,
		seqFrom: range.seqFrom,
		seqTo: range.seqTo,
	});
}

function toLogChunkRow(chunk: LogChunkIndex, source: AuthorizedLogSource) {
	const { range } = chunk;
	return {
		sourceKind: source.kind,
		sourceId: source.id,
		container: range.container,
		stream: range.stream,
		seqFrom: range.seqFrom,
		seqTo: range.seqTo,
		firstAt: new Date(chunk.firstAt),
		lastAt: new Date(chunk.lastAt),
		objectKey: objectKeyOf(range, source),
		bytes: chunk.bytes,
		compressed: true,
	};
}
