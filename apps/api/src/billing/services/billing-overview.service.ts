/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { IsolationLevel } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { MicroUsd } from '../../common/values/micro-usd.value';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { AutomaticPaymentsService } from '../../settlement/services/vouchers/automatic-payments.service';
import type { BillingMonthlySpendDto } from '../dto/billing-monthly-spend.dto';
import type { BillingOverviewDto } from '../dto/billing-overview.dto';
import { BillingBudget } from '../entities/billing-budget.entity';
import { OrganizationFunding } from '../entities/organization-funding.entity';
import { customerCreditBalances } from '../queries/ledger-balance.query';
import {
	dailyCosts,
	monthlyCosts,
	organizationMonthSpend,
} from '../queries/organization-spend.query';
import { unfundedDeletions } from '../queries/unfunded-deletions.query';
import { utcBillingMonth } from '../utils/billing-period.util';
import { fundingStop } from '../utils/funding/funding-stop.util';
import {
	billingMonthlySpend,
	monthlySpendStart,
} from '../utils/reporting/billing-monthly-spend.util';
import { billingOverview } from '../utils/reporting/billing-overview.util';
import { FundingStateService } from './funding-state.service';

@Injectable()
export class BillingOverviewService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly funding: FundingStateService,
		private readonly automaticPayments: AutomaticPaymentsService
	) {}

	overview(organizationId: string): Promise<BillingOverviewDto> {
		return this.entityManager.transactional(
			(manager) => this.snapshot(manager, organizationId),
			{ isolationLevel: IsolationLevel.REPEATABLE_READ, readOnly: true }
		);
	}

	monthlySpend(
		organizationId: string,
		months: number
	): Promise<BillingMonthlySpendDto> {
		return this.entityManager.transactional(
			async (manager) => {
				const observedAt = await databaseNow(manager);
				return billingMonthlySpend(
					observedAt,
					months,
					await monthlyCosts(
						manager,
						organizationId,
						monthlySpendStart(observedAt, months)
					)
				);
			},
			{ isolationLevel: IsolationLevel.REPEATABLE_READ, readOnly: true }
		);
	}

	creditBalances(
		organizationIds: readonly string[]
	): Promise<Map<string, MicroUsd>> {
		return customerCreditBalances(this.entityManager, organizationIds);
	}

	private async snapshot(
		manager: EntityManager,
		organizationId: string
	): Promise<BillingOverviewDto> {
		const observedAt = await databaseNow(manager);
		const month = utcBillingMonth(observedAt);
		const funding = await this.funding.of(manager, organizationId);
		const stop = fundingStop(
			await manager.findOne(OrganizationFunding, { organizationId })
		);
		return billingOverview({
			observedAt,
			month,
			budget: await manager.findOne(BillingBudget, { organizationId }),
			funding,
			stop,
			deletions: stop
				? await unfundedDeletions(manager, organizationId, stop)
				: {},
			monthSpend: await organizationMonthSpend(
				manager,
				organizationId,
				month.start
			),
			daily: await dailyCosts(manager, organizationId, month.start),
			automaticPayments: await this.automaticPayments.gap(
				manager,
				organizationId
			),
		});
	}
}
