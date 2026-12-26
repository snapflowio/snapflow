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
import { BillingBudgetMode } from '../../billing/constants/billing.constants';
import { FundingNoticeKind } from '../../billing/constants/funding.constants';
import { FundingNoticeEvent } from '../../billing/events/funding-notice.event';
import { budgetsPastWarning } from '../../billing/queries/organization-spend.query';
import { utcBillingMonth } from '../../billing/utils/billing-period.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { enqueueFundingNotice, noticeKey } from '../utils/notice-outbox.util';

@Injectable()
export class SpendLimitNoticeScanService {
	constructor(private readonly entityManager: EntityManager) {}

	async scan(): Promise<void> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		const monthStart = utcBillingMonth(now).start;
		for (const budget of await budgetsPastWarning(manager, monthStart)) {
			const kind = budget.monthSpendMicroUsd.atLeast(
				budget.monthlyLimitMicroUsd
			)
				? FundingNoticeKind.SPEND_LIMIT_REACHED
				: FundingNoticeKind.SPEND_LIMIT_WARNING;
			const monthlyLimitMicroUsd = budget.monthlyLimitMicroUsd.toString();
			await enqueueFundingNotice(
				manager,
				new FundingNoticeEvent(
					budget.organizationId,
					noticeKey(
						kind,
						budget.organizationId,
						monthStart.getTime(),
						monthlyLimitMicroUsd
					),
					{
						kind,
						monthSpendMicroUsd: budget.monthSpendMicroUsd.toString(),
						monthlyLimitMicroUsd,
						pausesRentals: budget.mode === BillingBudgetMode.BLOCK_NEW,
					},
					now
				)
			);
		}
	}
}
