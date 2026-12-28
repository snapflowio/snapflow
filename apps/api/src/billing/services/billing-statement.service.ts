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
import { BadRequestException, Injectable } from '@nestjs/common';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { BillingLedgerAccountCode } from '../constants/billing.constants';
import { BillingStatementErrorCode } from '../constants/billing-statement.constants';
import type {
	BillingStatementDto,
	BillingStatementSummaryDto,
} from '../dto/billing-statement.dto';
import {
	ESCROW_MEMO_ACCOUNT_CODES,
	firstLedgerActivity,
	hostStatementTotals,
	ledgerBalanceBefore,
	statementRefunds,
	statementTotals,
	statementUsageByResource,
	statementUsageSplit,
} from '../queries/billing-statement.query';
import {
	customerStatement,
	hostStatement,
	parseStatementMonth,
	statementPeriods,
	statementSummary,
} from '../utils/reporting/billing-statement.util';

@Injectable()
export class BillingStatementService {
	constructor(private readonly entityManager: EntityManager) {}

	list(organizationId: string): Promise<BillingStatementSummaryDto[]> {
		return this.entityManager.fork().transactional(
			async (manager) => {
				const now = await databaseNow(manager);
				const first = await firstLedgerActivity(manager, organizationId);
				return statementPeriods(first, now).map((period) =>
					statementSummary(period, now)
				);
			},
			{ readOnly: true }
		);
	}

	get(organizationId: string, month: string): Promise<BillingStatementDto> {
		const period = parseStatementMonth(month);
		if (!period) {
			throw new BadRequestException({
				code: BillingStatementErrorCode.MONTH_INVALID,
				message: 'The statement month must be formatted as YYYY-MM',
			});
		}
		return this.entityManager.fork().transactional(
			async (manager) => {
				const now = await databaseNow(manager);
				const { periodStart, periodEnd } = period;
				const range = [organizationId, periodStart, periodEnd] as const;
				return {
					...statementSummary(period, now),
					customer: customerStatement({
						totals: await statementTotals(manager, ...range),
						openingEscrowMicroUsd: await ledgerBalanceBefore(
							manager,
							organizationId,
							ESCROW_MEMO_ACCOUNT_CODES,
							periodStart
						),
						openingOwedMicroUsd: await ledgerBalanceBefore(
							manager,
							organizationId,
							[BillingLedgerAccountCode.RECEIVABLE_UNCOLLECTED],
							periodStart
						),
						usage: await statementUsageSplit(manager, ...range),
						refundsMicroUsd: await statementRefunds(manager, ...range),
						usageByResource: await statementUsageByResource(manager, ...range),
					}),
					host: hostStatement(await hostStatementTotals(manager, ...range)),
				};
			},
			{ isolationLevel: IsolationLevel.REPEATABLE_READ, readOnly: true }
		);
	}
}
