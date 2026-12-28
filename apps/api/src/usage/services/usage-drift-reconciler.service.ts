/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import type { SqlFragment } from '../../marketplace/queries/machine-eligibility.query';
import { Workload } from '../../workload/entities/workload.entity';
import {
	USAGE_LIFECYCLE_RECONCILIATION,
	UsageMode,
} from '../constants/usage-lifecycle.constants';
import { sandboxUsageMode, usageModeSql } from '../utils/usage-mode.util';
import { UsageLockService } from './usage-lock.service';
import { UsagePeriodService } from './usage-period.service';

interface DriftedSandboxRow {
	workloadId: string;
}

function notVisited(column: string, visited: ReadonlySet<string>): SqlFragment {
	if (visited.size === 0) return { sql: '', bindings: [] };
	return {
		sql: `AND ${column} <> ALL(ARRAY[?]::varchar[])`,
		bindings: [[...visited]],
	};
}

@Injectable()
export class UsageDriftReconcilerService {
	private readonly logger = new Logger(UsageDriftReconcilerService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly locks: UsageLockService,
		private readonly periods: UsagePeriodService
	) {}

	async reconcileUsageLifecycle(): Promise<void> {
		const pages = this.entityManager.fork();
		const visited = new Set<string>();
		for (
			let batch = 0;
			batch < USAGE_LIFECYCLE_RECONCILIATION.MAXIMUM_BATCHES;
			batch += 1
		) {
			const workloadIds = await this.findDriftedSandboxes(pages, visited);
			for (const workloadId of workloadIds) visited.add(workloadId);
			await this.reconcileBatch(workloadIds);
			if (workloadIds.length < USAGE_LIFECYCLE_RECONCILIATION.BATCH_SIZE) {
				return;
			}
		}
		this.logger.warn(
			'Usage lifecycle reconciliation reached its per-run batch limit'
		);
	}

	private async reconcileBatch(workloadIds: readonly string[]): Promise<void> {
		for (const workloadId of workloadIds) {
			try {
				await this.locks.tryWithSandboxLock(workloadId, () =>
					this.reconcileSandbox(workloadId)
				);
			} catch (error) {
				this.logger.error(
					`Failed to reconcile usage lifecycle for sandbox ${workloadId}`,
					error
				);
			}
		}
	}

	private async findDriftedSandboxes(
		manager: EntityManager,
		visited: ReadonlySet<string>
	): Promise<string[]> {
		const missingMode = usageModeSql('workload');
		const missingNotVisited = notVisited('workload.id', visited);
		const missingPeriods = await manager.execute<DriftedSandboxRow[]>(
			`SELECT workload.id AS "workloadId"
			 FROM "workload"
			 LEFT JOIN "workload_usage_periods" period
				ON period."workloadId" = workload.id AND period."endAt" IS NULL
			 WHERE ${missingMode.sql} IS NOT NULL
			   AND period.id IS NULL
			   ${missingNotVisited.sql}
			 LIMIT ?`,
			[
				...missingMode.bindings,
				...missingNotVisited.bindings,
				USAGE_LIFECYCLE_RECONCILIATION.BATCH_SIZE,
			]
		);
		const remaining =
			USAGE_LIFECYCLE_RECONCILIATION.BATCH_SIZE - missingPeriods.length;
		if (remaining === 0) {
			return missingPeriods.map(({ workloadId }) => workloadId);
		}
		const currentMode = usageModeSql('workload');
		const driftedNotVisited = notVisited('period."workloadId"', visited);
		const driftedPeriods = await manager.execute<DriftedSandboxRow[]>(
			`SELECT period."workloadId" AS "workloadId"
			 FROM "workload_usage_periods" period
			 LEFT JOIN "workload" ON workload.id = period."workloadId"
			 LEFT JOIN "workload_placement" placement
				ON placement."workloadId" = period."workloadId" AND placement."releasedAt" IS NULL
			 WHERE period."endAt" IS NULL
			   ${driftedNotVisited.sql}
			   AND (
				workload.id IS NULL
				OR ${currentMode.sql} IS DISTINCT FROM period.mode::text
				OR period."machineId" <> workload."machineId"
				OR placement.id IS NULL
				OR period."placementId" <> placement.id
				OR period.disk <> workload.disk
				OR (
					period.mode = ?
					AND (period.cpu <> workload.cpu OR period.mem <> workload.mem OR period.gpu <> workload.gpu)
				)
				OR (
					period.mode = ?
					AND (period.cpu <> 0 OR period.mem <> 0 OR period.gpu <> 0)
				)
			   )
			 LIMIT ?`,
			[
				...driftedNotVisited.bindings,
				...currentMode.bindings,
				UsageMode.FULL,
				UsageMode.DISK,
				remaining,
			]
		);
		return [
			...new Set(
				[...missingPeriods, ...driftedPeriods].map(
					({ workloadId }) => workloadId
				)
			),
		];
	}

	private async reconcileSandbox(workloadId: string): Promise<void> {
		await this.entityManager
			.fork()
			.transactional((manager) => this.reconcileLocked(manager, workloadId));
	}

	private async reconcileLocked(
		manager: EntityManager,
		workloadId: string
	): Promise<void> {
		const sandbox = await manager.findOne(
			Workload,
			{ id: workloadId },
			{ lockMode: LockMode.PESSIMISTIC_READ }
		);
		if (sandbox) {
			await this.periods.transition(
				sandbox,
				sandboxUsageMode(sandbox),
				manager
			);
			return;
		}
		const period = await this.periods.lockOpen(manager, workloadId);
		if (period) {
			await this.periods.close(manager, period, await databaseNow(manager));
		}
	}
}
