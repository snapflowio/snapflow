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
import { BYTES_PER_GIB } from '@snapflow/schemas/common/constants/byte.constants';
import { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import { LOG_BUDGET_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { addSeconds } from '../../common/utils/time.util';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	claimNoticeKey,
	releaseNoticeKey,
} from '../../notification/utils/notice-deduplication.util';
import {
	enqueueLogBudgetReachedNotice,
	noticeKey,
} from '../../notification/utils/notice-outbox.util';
import { LOG_BUDGET, LOG_RESERVATION } from '../constants/log.constants';
import { LogChunk } from '../entities/log-chunk.entity';
import { LogReservation } from '../entities/log-reservation.entity';
import { LogErrorCode } from '../enums/log-error-code.enum';
import {
	addLogVolume,
	type LogVolumeAddition,
	type LogVolumeKey,
	logVolumeToday,
	type StoredLogVolume,
} from '../queries/log-volume.query';
import type {
	BudgetedLogSourceKind,
	OrganizationLogSource,
} from '../types/log-source.types';
import {
	fitsLogBudget,
	type LogUpload,
	logVolumesOf,
} from '../utils/log-upload.util';
import { LogWriterService } from './log-writer.service';

const LOG_NAME: Readonly<Record<BudgetedLogSourceKind, string>> = {
	[LogSourceKind.WORKLOAD]: 'runtime logs',
	[LogSourceKind.DEPLOYMENT]: 'build output',
};

interface LogBudgetExceeded {
	requested: LogVolumeAddition;
	stored: StoredLogVolume;
}

function budgetExceededMessage(kind: BudgetedLogSourceKind): string {
	return `The organization reached its daily limit of ${LOG_BUDGET.DAILY_BYTES[kind] / BYTES_PER_GIB} GiB of compressed ${LOG_NAME[kind]}, so new log lines are not stored.`;
}

@Injectable()
export class LogBudgetService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly writer: LogWriterService
	) {}

	async reserve(
		machineId: string,
		uploads: readonly LogUpload[]
	): Promise<void> {
		const budgeted = uploads.filter(({ source }) => source.organizationId);
		const exceeded = await this.entityManager
			.fork()
			.transactional((manager) => this.charge(manager, machineId, budgeted));
		if (exceeded)
			await this.refuse(uploads, exceeded.requested, exceeded.stored);
	}

	private async charge(
		manager: EntityManager,
		machineId: string,
		uploads: readonly LogUpload[]
	): Promise<LogBudgetExceeded | null> {
		if (uploads.length === 0) return null;
		for (const { organizationId, kind } of logVolumesOf(machineId, uploads)) {
			await lockAdvisoryKey(
				manager,
				`${organizationId}:${kind}`,
				LOG_BUDGET_LOCK_NAMESPACE
			);
		}
		const now = await databaseNow(manager);
		const objectKey = { $in: uploads.map((upload) => upload.objectKey) };
		const reservations = await manager.find(
			LogReservation,
			{ objectKey, expiresAt: { $gt: now } },
			{ disableIdentityMap: true }
		);
		const stored = await manager.find(
			LogChunk,
			{ objectKey },
			{ fields: ['objectKey', 'bytes'], disableIdentityMap: true }
		);
		const sizes = new Map(
			[...reservations, ...stored].map((paid) => [paid.objectKey, paid.bytes])
		);
		const fresh: LogUpload[] = [];
		for (const upload of uploads) {
			const reserved = sizes.get(upload.objectKey);
			if (reserved === undefined) {
				sizes.set(upload.objectKey, upload.bytes);
				fresh.push(upload);
			} else if (reserved !== upload.bytes) {
				throw new ConflictException(
					apiError(
						LogErrorCode.CHUNK_SIZE_CHANGED,
						`Log chunk ${upload.objectKey} was already reserved with a different size. Request its upload target with the reserved size.`
					)
				);
			}
		}
		const volumes = logVolumesOf(machineId, fresh);
		for (const requested of volumes) {
			const stored = await logVolumeToday(manager, requested);
			const dailyBytes = LOG_BUDGET.DAILY_BYTES[requested.kind];
			if (!fitsLogBudget(requested.bytes, stored, dailyBytes)) {
				return { requested, stored };
			}
		}
		if (fresh.length > 0) {
			const expiresAt = addSeconds(now, LOG_RESERVATION.TTL_SECONDS);
			await manager
				.createQueryBuilder(LogReservation)
				.insert(
					fresh.map(({ objectKey, bytes }) => ({ objectKey, bytes, expiresAt }))
				)
				.onConflict(['objectKey'])
				.merge(['bytes', 'expiresAt'])
				.execute();
		}
		for (const volume of volumes) await addLogVolume(manager, volume);
		return null;
	}

	private async refuse(
		uploads: readonly LogUpload[],
		{ organizationId, kind }: LogVolumeKey,
		stored: StoredLogVolume
	): Promise<never> {
		const manager = this.entityManager.fork();
		const dailyBytes = LOG_BUDGET.DAILY_BYTES[kind];
		await enqueueLogBudgetReachedNotice(manager, {
			organizationId,
			day: stored.day,
			logName: LOG_NAME[kind],
			limitGib: dailyBytes / BYTES_PER_GIB,
		});
		for (const source of new Set(uploads.map((upload) => upload.source))) {
			if (source.organizationId === organizationId && source.kind === kind) {
				await this.reportDropped(manager, source, stored.day);
			}
		}
		throw new ConflictException(
			apiError(LogErrorCode.BUDGET_EXCEEDED, budgetExceededMessage(kind))
		);
	}

	private async reportDropped(
		manager: EntityManager,
		source: OrganizationLogSource,
		day: string
	): Promise<void> {
		const { kind, id } = source;
		const key = noticeKey(LOG_BUDGET.NOTICE_KEY_PREFIX, kind, id, day);
		if (!(await claimNoticeKey(manager, key))) return;
		try {
			await this.writer.append(source, [
				`${budgetExceededMessage(kind)} New lines are stored again from 00:00 UTC.`,
			]);
		} catch (error) {
			await releaseNoticeKey(manager, key);
			throw error;
		}
	}
}
