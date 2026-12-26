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
import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { BILLING_POLICY } from '../../billing/constants/billing-policy.constants';
import { keysetRows } from '../../common/utils/pagination/keyset-pages.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { PlacementPrice } from '../../marketplace/entities/placement-price.entity';
import { Workload } from '../../workload/entities/workload.entity';
import { USAGE_WINDOW_BATCH_SIZE } from '../constants/usage-lifecycle.constants';
import { WorkloadUsagePeriod } from '../entities/workload-usage-period.entity';
import {
	expiredUsagePeriods,
	type RotationCursor,
} from '../queries/expired-usage-period.query';
import { sandboxUsageMode } from '../utils/usage-mode.util';
import { UsageLockService } from './usage-lock.service';
import { UsagePeriodService } from './usage-period.service';

@Injectable()
export class UsageWindowRotationService {
	private readonly logger = new Logger(UsageWindowRotationService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly locks: UsageLockService,
		private readonly periods: UsagePeriodService
	) {}

	async closeAndReopenUsagePeriods(): Promise<void> {
		const windowMilliseconds =
			BILLING_POLICY.accountingWindowMinutes * MILLISECONDS_PER_MINUTE;
		const pages = this.entityManager.fork();
		const observedAt = await databaseNow(pages);
		const currentWindowStartedAt = new Date(
			Math.floor(observedAt.getTime() / windowMilliseconds) * windowMilliseconds
		);
		let failed = 0;
		for await (const { id, workloadId } of keysetRows({
			limit: USAGE_WINDOW_BATCH_SIZE,
			load: (after: RotationCursor | null, limit) =>
				expiredUsagePeriods(pages, currentWindowStartedAt, after, limit),
			keyOf: (period) => period,
		})) {
			try {
				await this.locks.tryWithSandboxLock(workloadId, () =>
					this.rotate(id, workloadId, windowMilliseconds)
				);
			} catch (error) {
				failed += 1;
				this.logger.error(
					`Error closing and reopening usage period ${id}`,
					error
				);
			}
		}
		if (failed > 0) {
			throw new Error(
				`${failed} usage periods could not be closed and reopened; they are retried on the next run`
			);
		}
	}

	private async rotate(
		usagePeriodId: string,
		workloadId: string,
		windowMilliseconds: number
	): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const sandbox = await manager.findOne(
				Workload,
				{ id: workloadId },
				{ lockMode: LockMode.PESSIMISTIC_READ }
			);
			const current = await manager.findOne(
				WorkloadUsagePeriod,
				{ id: usagePeriodId, endAt: null },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!current) return;
			const placementPrice = await manager.findOneOrFail(PlacementPrice, {
				id: current.placementPriceId,
			});
			const windowEnd = rotationBoundary(
				current.startAt,
				placementPrice.endedAt,
				windowMilliseconds
			);
			if (sandbox && sandboxUsageMode(sandbox) === current.mode) {
				await this.periods.split(manager, current, sandbox, windowEnd);
			} else {
				await this.periods.close(manager, current, windowEnd);
			}
		});
	}
}

function rotationBoundary(
	startedAt: Date,
	priceEndedAt: Date | null,
	windowMilliseconds: number
): Date {
	const windowEnd = utcWindowEnd(startedAt, windowMilliseconds);
	return priceEndedAt && priceEndedAt < windowEnd
		? new Date(Math.max(priceEndedAt.getTime(), startedAt.getTime()))
		: windowEnd;
}

function utcWindowEnd(startedAt: Date, windowMilliseconds: number): Date {
	return new Date(
		(Math.floor(startedAt.getTime() / windowMilliseconds) + 1) *
			windowMilliseconds
	);
}
