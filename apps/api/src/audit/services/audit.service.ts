/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RequestContext, raw } from '@mikro-orm/core';
import { EntityManager, MikroORM } from '@mikro-orm/postgresql';
import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import type { CursorPage } from '../../common/dto/cursor-page.dto';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { createRangeFilter } from '../../common/utils/pagination/range-filter.util';
import { addMilliseconds } from '../../common/utils/time.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { TransactionCommitHooks } from '../../infra/database/subscribers/transaction-commit-hooks.subscriber';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import {
	AUDIT_JOB_LOCK,
	AUDIT_PERSISTENCE,
} from '../constants/audit-persistence.constants';
import { CreateAuditLogInternalDto } from '../dto/create-audit-log-internal.dto';
import { UpdateAuditLogInternalDto } from '../dto/update-audit-log-internal.dto';
import { AuditLog } from '../entities/audit-log.entity';
import type { AuditLogFilter } from '../types/audit-filter.types';

type CompletedAuditLogDto = CreateAuditLogInternalDto & { statusCode: number };

const MERGE_AUDIT_METADATA_SQL = `coalesce("metadata", '{}'::jsonb) || ?::jsonb`;

@Injectable()
export class AuditService {
	private readonly logger = new Logger(AuditService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly orm: MikroORM,
		private readonly configService: TypedConfigService,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly commitHooks: TransactionCommitHooks
	) {}

	async createLog(createDto: CreateAuditLogInternalDto): Promise<AuditLog> {
		const auditLog = new AuditLog(createDto);
		await this.entityManager.fork().persist(auditLog).flush();
		return auditLog;
	}

	async createCompletedLog(createDto: CompletedAuditLogDto): Promise<void> {
		const auditLog = new AuditLog(createDto);
		await this.entityManager.fork().persist(auditLog).flush();
		this.echo(auditLog);
	}

	stageCompletedLog(
		manager: EntityManager,
		createDto: CompletedAuditLogDto
	): void {
		const auditLog = new AuditLog(createDto);
		manager.persist(auditLog);
		this.commitHooks.runAfterCommit(manager, () => this.echo(auditLog));
	}

	async updateLog(
		id: string,
		updateDto: UpdateAuditLogInternalDto
	): Promise<void> {
		const manager = this.entityManager.fork();
		const updated = await manager.nativeUpdate(
			AuditLog,
			{ id, statusCode: null },
			{
				...(updateDto.statusCode ? { statusCode: updateDto.statusCode } : {}),
				...(updateDto.errorMessage
					? { errorMessage: updateDto.errorMessage }
					: {}),
				...(updateDto.targetId ? { targetId: updateDto.targetId } : {}),
				...(updateDto.organizationId
					? { organizationId: updateDto.organizationId }
					: {}),
				...(updateDto.metadata
					? {
							metadata: raw(MERGE_AUDIT_METADATA_SQL, [
								JSON.stringify(updateDto.metadata),
							]),
						}
					: {}),
			}
		);
		if (updated === 0) {
			throw new ForbiddenException(
				`Audit log ${id} does not exist or is finalized and immutable.`
			);
		}

		if (this.configService.get('audit.consoleLogEnabled')) {
			this.echo(await manager.findOneOrFail(AuditLog, { id }));
		}
	}

	private echo(auditLog: AuditLog): void {
		if (this.configService.get('audit.consoleLogEnabled')) {
			this.logger.log(`AUDIT_ENTRY: ${JSON.stringify(auditLog)}`);
		}
	}

	getOrganizationLogs(
		organizationId: string,
		limit: number,
		filters?: AuditLogFilter,
		cursor?: string
	): Promise<CursorPage<AuditLog>> {
		const createdAt = createRangeFilter(filters?.from, filters?.to);
		return findCursorPage(this.entityManager, AuditLog, {
			where: { organizationId, ...(createdAt ? { createdAt } : {}) },
			orderBy: { createdAt: 'DESC', id: 'DESC' },
			limit,
			cursor,
		});
	}

	async resolveDanglingLogs(): Promise<void> {
		await this.redisLockProvider.runExclusive(
			AUDIT_JOB_LOCK.RESOLVE_DANGLING_KEY,
			AUDIT_JOB_LOCK.TTL_SECONDS,
			() => this.resolveDanglingLogsExclusively()
		);
	}

	private async resolveDanglingLogsExclusively(): Promise<void> {
		await RequestContext.create(this.orm.em, () =>
			this.resolveDanglingLogsInContext()
		);
	}

	private async resolveDanglingLogsInContext(): Promise<void> {
		const danglingBefore = addMilliseconds(
			await databaseNow(this.entityManager),
			-AUDIT_PERSISTENCE.DANGLING_LOG_AGE_MILLISECONDS
		);
		const danglingLogs = await this.entityManager.find(
			AuditLog,
			{
				statusCode: null,
				createdAt: {
					$lt: danglingBefore,
				},
			},
			{
				orderBy: { createdAt: 'ASC', id: 'ASC' },
				limit: AUDIT_PERSISTENCE.DANGLING_LOG_BATCH_SIZE,
			}
		);

		for (const log of danglingLogs) {
			log.statusCode = AUDIT_PERSISTENCE.UNKNOWN_STATUS_CODE;
			if (this.configService.get('audit.consoleLogEnabled')) {
				this.logger.log(`AUDIT_ENTRY: ${JSON.stringify(log)}`);
			}
		}

		await this.entityManager.flush();
		this.logger.debug(`Resolved ${danglingLogs.length} dangling audit logs`);
	}
}
