/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type {
	LogQuery,
	ServiceLogQuery,
} from '@snapflow/schemas/log/schemas/log-query.schema';
import { compareLogLines } from '@snapflow/schemas/log/utils/log-lines.util';
import { sinceCutoff } from '@snapflow/schemas/log/utils/log-since.util';
import { apiError } from '../../common/utils/error/api-error.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { LOG_READ_LIMITS } from '../constants/log.constants';
import type { LogLineDto, LogLinesDto } from '../dto/log-line.dto';
import type { LogChunk } from '../entities/log-chunk.entity';
import { LogErrorCode } from '../enums/log-error-code.enum';
import { latestBuildLogSource } from '../queries/build-log-source.query';
import { type LogChunkCursor, logChunkPage } from '../queries/log-chunk.query';
import { serviceLogSources } from '../queries/service-log-source.query';
import type { LogSource } from '../types/log-source.types';
import { inflateLogChunk, parseLogChunk } from '../utils/log-chunk-codec.util';
import {
	chunkLines,
	type LogLineFilter,
	latestMatchingLines,
} from '../utils/log-lines.util';
import { LogObjectStoreService } from './log-object-store.service';

interface ScanBudget {
	chunks: number;
	bytes: number;
}

interface LogScan {
	query: LogQuery;
	filter: LogLineFilter;
	budget: ScanBudget;
	newestFirst: LogChunk[];
	lines: LogLineDto[];
}

interface ChunkContent {
	bytes: number;
	lines: LogLineDto[];
}

interface SourceScan {
	source: LogSource;
	unreadUntil: Date | null;
	before?: LogChunkCursor;
	finished: boolean;
}

const UNREADABLE_CHUNK: ChunkContent = { bytes: 0, lines: [] };

@Injectable()
export class LogReaderService {
	private readonly logger = new Logger(LogReaderService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly objects: LogObjectStoreService
	) {}

	async readBuild(
		buildReference: string,
		query: LogQuery
	): Promise<LogLinesDto> {
		const source = await latestBuildLogSource(
			this.entityManager.fork(),
			buildReference
		);
		if (!source) {
			throw new NotFoundException(
				apiError(
					LogErrorCode.BUILD_LOGS_NOT_FOUND,
					'No build ran for this image yet, so it has no build logs. Build it first.'
				)
			);
		}
		return this.read(source, query);
	}

	read(source: LogSource, query: LogQuery): Promise<LogLinesDto> {
		return this.readNewest(
			[{ source, unreadUntil: null, finished: false }],
			query
		);
	}

	async readService(
		serviceId: string,
		query: ServiceLogQuery
	): Promise<LogLinesDto> {
		const sources = await serviceLogSources(this.entityManager.fork(), {
			serviceId,
			deploymentId: query.deploymentId,
			since: sinceCutoff(query.since, new Date()),
			limit: LOG_READ_LIMITS.MAXIMUM_SERVICE_SOURCES,
		});
		return this.readNewest(
			sources.map(({ lastAt, ...source }) => ({
				source,
				unreadUntil: lastAt,
				finished: false,
			})),
			query
		);
	}

	private async readNewest(
		sources: readonly SourceScan[],
		query: LogQuery
	): Promise<LogLinesDto> {
		const scan: LogScan = {
			query,
			filter: {
				since: sinceCutoff(query.since, new Date()),
				search: query.search,
			},
			budget: { chunks: 0, bytes: 0 },
			newestFirst: [],
			lines: [],
		};
		while (withinBudget(scan.budget)) {
			const behind = sourcesBehind(sources, scan);
			if (behind.length > 0) {
				await this.listChunks(behind, scan);
				continue;
			}
			const [next] = scan.newestFirst;
			if (!next || !mayAddLines(next.lastAt, scan)) break;
			await this.readChunks(takeNewestChunks(sources, scan), scan);
		}
		return { lines: scan.lines };
	}

	private async listChunks(
		sources: readonly SourceScan[],
		scan: LogScan
	): Promise<void> {
		const { query, filter } = scan;
		const manager = this.entityManager.fork();
		const pages = await Promise.all(
			sources.map(async (source) => {
				const page = await logChunkPage(manager, {
					source: source.source,
					container: query.container,
					since: filter.since,
					before: source.before,
					limit: LOG_READ_LIMITS.CHUNKS_PER_PAGE,
				});
				const last = page.at(-1);
				if (last && page.length === LOG_READ_LIMITS.CHUNKS_PER_PAGE) {
					source.before = { seqTo: last.seqTo, id: last.id };
					source.unreadUntil = last.lastAt;
				} else {
					source.finished = true;
				}
				return page;
			})
		);
		scan.newestFirst = [...scan.newestFirst, ...pages.flat()].sort(
			(left, right) => right.lastAt.getTime() - left.lastAt.getTime()
		);
	}

	private async readChunks(
		group: readonly LogChunk[],
		scan: LogScan
	): Promise<void> {
		const contents = await Promise.all(
			group.map((chunk) => this.chunkContent(chunk, scan))
		);
		const read: LogLineDto[] = [];
		for (const { bytes, lines } of contents) {
			if (!withinBudget(scan.budget)) break;
			scan.budget.chunks += 1;
			scan.budget.bytes += bytes;
			read.push(...lines);
		}
		scan.lines = [...scan.lines, ...read]
			.sort(compareLogLines)
			.slice(-scan.query.tail);
	}

	private async chunkContent(
		chunk: LogChunk,
		{ query, filter }: LogScan
	): Promise<ChunkContent> {
		const body = await this.objects.read(chunk.objectKey);
		if (!body) {
			this.logger.warn(
				`Log chunk object ${chunk.objectKey} is missing or too large`
			);
			return UNREADABLE_CHUNK;
		}
		try {
			const content = await inflateLogChunk(body, chunk.compressed);
			const lines = latestMatchingLines(
				chunkLines(
					{
						source: chunk.sourceId,
						container: chunk.container,
						stream: chunk.stream,
					},
					parseLogChunk(content)
				),
				filter,
				query.tail
			);
			return { bytes: content.byteLength, lines };
		} catch (error) {
			this.logger.warn(
				`Log chunk object ${chunk.objectKey} is damaged: ${errorMessage(error)}`
			);
			return UNREADABLE_CHUNK;
		}
	}
}

function withinBudget(budget: ScanBudget): boolean {
	return (
		budget.chunks < LOG_READ_LIMITS.MAXIMUM_SCANNED_CHUNKS &&
		budget.bytes < LOG_READ_LIMITS.MAXIMUM_SCANNED_BYTES
	);
}

function mayAddLines(until: Date, { lines, query }: LogScan): boolean {
	return lines.length < query.tail || until >= new Date(lines[0].time);
}

function takeNewestChunks(
	sources: readonly SourceScan[],
	{ newestFirst }: LogScan
): LogChunk[] {
	const unlisted = sources.filter(({ finished }) => !finished);
	const following = newestFirst
		.slice(1, LOG_READ_LIMITS.CONCURRENT_CHUNKS)
		.filter(({ lastAt }) =>
			unlisted.every(
				({ unreadUntil }) => unreadUntil !== null && lastAt > unreadUntil
			)
		);
	return newestFirst.splice(0, 1 + following.length);
}

function sourcesBehind(
	sources: readonly SourceScan[],
	scan: LogScan
): SourceScan[] {
	const [next] = scan.newestFirst;
	return sources
		.filter(
			({ finished, unreadUntil }) =>
				!finished &&
				(unreadUntil === null ||
					((!next || unreadUntil >= next.lastAt) &&
						mayAddLines(unreadUntil, scan)))
		)
		.sort(
			(left, right) =>
				(right.unreadUntil?.getTime() ?? 0) - (left.unreadUntil?.getTime() ?? 0)
		)
		.slice(0, LOG_READ_LIMITS.CONCURRENT_SOURCES);
}
