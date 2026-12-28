/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder, RequestContext } from '@mikro-orm/core';
import { EntityManager, MikroORM } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import type { CursorPage } from '../../common/dto/cursor-page.dto';
import { errorMessage } from '../../common/utils/error/error.util';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import {
	ABUSE_LADDER,
	ABUSE_THROTTLE,
	ABUSE_THROTTLE_RELEASE_JOB,
	ABUSE_TIGHT_CAPS,
} from '../constants/abuse.constants';
import {
	type AbuseCaseDto,
	type AbuseCaseListItemDto,
	type AbuseCaseListQueryDto,
	toAbuseCaseDto,
} from '../dto/abuse-case.dto';
import { AbuseAppeal } from '../entities/abuse-appeal.entity';
import { AbuseCase } from '../entities/abuse-case.entity';
import { AbuseCaseStatus } from '../enums/abuse-case-status.enum';
import {
	quietCaseFilter,
	STOPPED_CASE_STATUSES,
} from '../utils/abuse-ladder.util';
import { AbuseCaseActionService } from './abuse-case-action.service';
import { AbuseEnforcementService } from './abuse-enforcement.service';
import { AbuseLadderService } from './abuse-ladder.service';

interface IdentifierRow {
	id: string;
}

const UNENFORCED_CASES_SQL = `SELECT abuse_case.id
	FROM abuse_case
	WHERE abuse_case.status <> ?
	  AND (
	    (abuse_case.status = ANY(ARRAY[?]::varchar[]) AND abuse_case."pausedAt" IS NULL)
	    OR EXISTS (
	      SELECT 1 FROM workload
	      WHERE workload."ownerKind" = abuse_case."ownerKind"
	        AND workload."ownerId" = abuse_case."ownerId"
	        AND workload.state <> ?
	        AND workload."desiredState" <> ?
	        AND (
	          abuse_case."terminatedAt" IS NOT NULL
	          OR (COALESCE(abuse_case."throttledAt", abuse_case."capsTightenedAt") IS NOT NULL
	            AND workload."networkThrottleConnectionsPerSecond" IS DISTINCT FROM
	              CASE WHEN abuse_case."capsTightenedAt" IS NULL THEN ?::integer ELSE ?::integer END)
	          OR (abuse_case."egressBlockedAt" IS NOT NULL AND NOT workload."abuseEgressBlock")
	          OR ((abuse_case.status = ANY(ARRAY[?]::varchar[])
	              OR COALESCE(abuse_case."pausedAt", abuse_case."organizationSuspendedAt") IS NOT NULL)
	            AND (NOT workload."abuseHold" OR workload.state = ?))
	        )
	    )
	  )
	ORDER BY abuse_case."lastSeenAt" ASC
	LIMIT ?`;

const ORPHANED_CONTROLS_SQL = `SELECT workload.id
	FROM workload
	WHERE (workload."networkThrottleConnectionsPerSecond" IS NOT NULL OR workload."abuseEgressBlock" OR workload."abuseHold")
	  AND workload.state <> ?
	  AND NOT EXISTS (
	    SELECT 1 FROM abuse_case
	    WHERE abuse_case."ownerKind" = workload."ownerKind"
	      AND abuse_case."ownerId" = workload."ownerId"
	      AND abuse_case.status <> ?
	  )
	LIMIT ?`;

@Injectable()
export class AbuseCaseService {
	private readonly logger = new Logger(AbuseCaseService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly orm: MikroORM,
		private readonly ladder: AbuseLadderService,
		private readonly actions: AbuseCaseActionService,
		private readonly enforcement: AbuseEnforcementService
	) {}

	async list(
		query: AbuseCaseListQueryDto
	): Promise<CursorPage<AbuseCaseListItemDto>> {
		const page = await findCursorPage(this.entityManager, AbuseCase, {
			where: query.status ? { status: query.status } : {},
			orderBy: { lastSeenAt: QueryOrder.DESC, id: QueryOrder.DESC },
			limit: query.limit,
			cursor: query.cursor,
		});
		const openAppeals = await this.entityManager.find(
			AbuseAppeal,
			{
				abuseCaseId: { $in: page.items.map(({ id }) => id) },
				decidedAt: null,
			},
			{ fields: ['abuseCaseId', 'submittedAt'], disableIdentityMap: true }
		);
		const pendingSince = new Map(
			openAppeals.map(({ abuseCaseId, submittedAt }) => [
				abuseCaseId,
				submittedAt.toISOString(),
			])
		);
		return {
			...page,
			items: page.items.map((abuseCase) => ({
				...toAbuseCaseDto(abuseCase),
				appealPendingSince: pendingSince.get(abuseCase.id) ?? null,
			})),
		};
	}

	async resolve(caseId: string, resolvedBy: string): Promise<AbuseCaseDto> {
		return toAbuseCaseDto(await this.actions.resolve(caseId, resolvedBy));
	}

	async releaseQuietCases(): Promise<void> {
		await RequestContext.create(this.orm.em, async () => {
			await this.releaseQuiet();
			await this.releaseOrphanedControls();
			await this.enforceCases();
			await this.ladder.liftClearedSuspensions(
				ABUSE_THROTTLE_RELEASE_JOB.batchSize
			);
		});
	}

	private async releaseQuiet(): Promise<void> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		const quietSince = new Date(
			now.getTime() - ABUSE_LADDER.releaseAfterQuietMilliseconds
		);
		const quiet = await manager.find(AbuseCase, quietCaseFilter(quietSince), {
			fields: ['id'],
			orderBy: { lastSeenAt: QueryOrder.ASC },
			limit: ABUSE_THROTTLE_RELEASE_JOB.batchSize,
		});
		for (const { id } of quiet) {
			await this.ladder
				.releaseQuiet(id, quietSince)
				.catch((error: unknown) =>
					this.logger.warn(
						`Could not release quiet abuse case ${id}: ${errorMessage(error)}`
					)
				);
		}
	}

	private async enforceCases(): Promise<void> {
		const rows = await this.entityManager
			.fork()
			.execute<IdentifierRow[]>(UNENFORCED_CASES_SQL, [
				AbuseCaseStatus.RESOLVED,
				[...STOPPED_CASE_STATUSES],
				WorkloadState.DESTROYED,
				WorkloadDesiredState.DESTROYED,
				ABUSE_THROTTLE.connectionsPerSecond,
				ABUSE_TIGHT_CAPS.connectionsPerSecond,
				[...STOPPED_CASE_STATUSES],
				WorkloadState.STARTED,
				ABUSE_THROTTLE_RELEASE_JOB.batchSize,
			]);
		for (const { id } of rows) {
			await this.ladder
				.enforceCase(id)
				.catch((error: unknown) =>
					this.logger.warn(
						`Could not enforce abuse case ${id}: ${errorMessage(error)}`
					)
				);
		}
	}

	private async releaseOrphanedControls(): Promise<void> {
		const rows = await this.entityManager
			.fork()
			.execute<IdentifierRow[]>(ORPHANED_CONTROLS_SQL, [
				WorkloadState.DESTROYED,
				AbuseCaseStatus.RESOLVED,
				ABUSE_THROTTLE_RELEASE_JOB.batchSize,
			]);
		for (const { id } of rows) {
			await this.enforcement.releaseWorkload(id);
		}
	}
}
