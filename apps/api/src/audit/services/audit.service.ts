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
import { addMilliseconds } from '../../common/utils/time.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { TransactionCommitHooks } from '../../infra/database/subscribers/transaction-commit-hooks.subscriber';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { AUDIT_PERSISTENCE } from '../constants/audit-persistence.constants';
import { AuditLog } from '../entities/audit-log.entity';
import type {
	CreateAuditLogInput,
	UpdateAuditLogInput,
} from '../types/audit-log.types';
import {
	type AuditLogFilter,
	auditLogConditions,
} from '../utils/audit-filter.util';

type CompletedAuditLogInput = CreateAuditLogInput & { statusCode: number };

const MERGE_AUDIT_METADATA_SQL = `coalesce("metadata", '{}'::jsonb) || ?::jsonb`;

@Injectable()
export class AuditService {
	private readonly logger = new Logger(AuditService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly orm: MikroORM,
		private readonly configService: TypedConfigService,
		private readonly commitHooks: TransactionCommitHooks
	) {}

	async createLog(input: CreateAuditLogInput): Promise<AuditLog> {
		const auditLog = new AuditLog(input);
		await this.entityManager.fork().persist(auditLog).flush();
		return auditLog;
	}

	async createCompletedLog(input: CompletedAuditLogInput): Promise<void> {
		const auditLog = new AuditLog(input);
		await this.entityManager.fork().persist(auditLog).flush();
		this.echo(auditLog);
	}

	stageCompletedLog(
		manager: EntityManager,
		input: CompletedAuditLogInput
	): void {
		const auditLog = new AuditLog(input);
		manager.persist(auditLog);
		this.commitHooks.runAfterCommit(manager, () => this.echo(auditLog));
	}

	async updateLog(id: string, changes: UpdateAuditLogInput): Promise<void> {
		const manager = this.entityManager.fork();
		const updated = await manager.nativeUpdate(
			AuditLog,
			{ id, statusCode: null },
			{
				...(changes.statusCode ? { statusCode: changes.statusCode } : {}),
				...(changes.errorMessage ? { errorMessage: changes.errorMessage } : {}),
				...(changes.targetId ? { targetId: changes.targetId } : {}),
				...(changes.organizationId
					? { organizationId: changes.organizationId }
					: {}),
				...(changes.metadata
					? {
							metadata: raw(MERGE_AUDIT_METADATA_SQL, [
								JSON.stringify(changes.metadata),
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
		filter: AuditLogFilter,
		cursor?: string
	): Promise<CursorPage<AuditLog>> {
		return findCursorPage(this.entityManager, AuditLog, {
			where: auditLogConditions(organizationId, filter),
			orderBy: { createdAt: 'DESC', id: 'DESC' },
			limit,
			cursor,
		});
	}

	async resolveDanglingLogs(): Promise<void> {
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
