/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	LockMode,
	RequestContext,
	TransactionPropagation,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { BILLING_POLICY } from '../../billing/constants/billing-policy.constants';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { millisecondsBetween } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { PlacementPrice } from '../../marketplace/entities/placement-price.entity';
import { Sandbox } from '../../sandbox/entities/sandbox.entity';
import {
	USAGE_JOB,
	USAGE_WINDOW_BATCH_SIZE,
} from '../constants/usage-lifecycle.constants';
import { SandboxUsagePeriod } from '../entities/sandbox-usage-period.entity';
import {
	expiredUsagePeriods,
	type RotationCursor,
} from '../queries/expired-usage-period.query';
import { remainingMinimum } from '../utils/billable-window.util';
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
		await RequestContext.create(this.entityManager, () =>
			this.locks.tryWithJobLock(USAGE_JOB.WINDOW_ROTATION, () =>
				this.rotateExpiredPeriods()
			)
		);
	}

	private async rotateExpiredPeriods(): Promise<void> {
		const windowMilliseconds =
			BILLING_POLICY.accountingWindowMinutes * MILLISECONDS_PER_MINUTE;
		const observedAt = await databaseNow(this.entityManager);
		const currentWindowStartedAt = new Date(
			Math.floor(observedAt.getTime() / windowMilliseconds) * windowMilliseconds
		);
		let after: RotationCursor | null = null;
		let failed = 0;
		for (;;) {
			scopedAbortSignal()?.throwIfAborted();
			const usagePeriods = await expiredUsagePeriods(
				this.entityManager,
				currentWindowStartedAt,
				after,
				USAGE_WINDOW_BATCH_SIZE
			);
			for (const usagePeriod of usagePeriods) {
				try {
					await this.locks.tryWithSandboxLock(usagePeriod.sandboxId, () =>
						this.rotate(usagePeriod.id, windowMilliseconds)
					);
				} catch (error) {
					failed += 1;
					this.logger.error(
						`Error closing and reopening usage period ${usagePeriod.id}`,
						error
					);
				}
			}
			const last = usagePeriods.at(-1);
			if (!last || usagePeriods.length < USAGE_WINDOW_BATCH_SIZE) break;
			after = { startAt: last.startAt, id: last.id };
		}
		if (failed > 0) {
			throw new Error(
				`${failed} usage periods could not be closed and reopened; they are retried on the next run`
			);
		}
	}

	private async rotate(
		usagePeriodId: string,
		windowMilliseconds: number
	): Promise<void> {
		await this.entityManager.transactional(
			async (manager) => {
				const current = await manager.findOne(
					SandboxUsagePeriod,
					{ id: usagePeriodId, endAt: null },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				if (!current) return;
				const sandbox = await manager.findOne(
					Sandbox,
					{ id: current.sandboxId },
					{ lockMode: LockMode.PESSIMISTIC_READ }
				);
				const placementPrice = await manager.findOneOrFail(PlacementPrice, {
					id: current.placementPriceId,
				});
				const windowEnd = rotationBoundary(
					current.startAt,
					placementPrice.endedAt,
					windowMilliseconds
				);
				const usageMode = sandboxUsageMode(sandbox);
				const continues = sandbox !== null && usageMode === current.mode;
				const carried = continues
					? remainingMinimum(
							current.minimumMillis,
							millisecondsBetween(current.startAt, windowEnd)
						)
					: 0;
				current.minimumMillis -= carried;
				await this.periods.close(manager, current, windowEnd);
				if (sandbox && continues) {
					await this.periods.open(manager, sandbox, current.mode, windowEnd, {
						runningSince: current.runningSince,
						minimumMillis: carried,
					});
				}
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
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
