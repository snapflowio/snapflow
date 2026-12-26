/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { BASIS_POINTS_SCALE } from '../../common/constants/money.constants';
import { MicroUsd } from '../../common/values/micro-usd.value';
import type { BillingBudgetMode } from '../constants/billing.constants';
import type { BillingMonthlyCostDto } from '../dto/billing-monthly-spend.dto';
import type { BillingDailyCostDto } from '../dto/billing-overview.dto';
import { EFFECTIVE_BILLING_LINE_AMOUNT_SQL } from '../utils/line-item/billing-line-query.util';

const ORGANIZATION_SPEND_SQL = `(
	SELECT line."customerOrganizationId" AS "organizationId",
		line."periodEnd" AS "spentAt",
		${EFFECTIVE_BILLING_LINE_AMOUNT_SQL} AS "amountMicroUsd"
	FROM billing_line_item line
	UNION ALL
	SELECT charge."organizationId", charge."serviceHour", charge."amountMicroUsd"
	FROM storage_charge charge
) spend`;

const UTC_DAY_SQL = `to_char(spend."spentAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD')`;
const UTC_MONTH_SQL = `to_char(spend."spentAt" AT TIME ZONE 'UTC', 'YYYY-MM')`;

const BUDGETS_PAST_WARNING_SQL = `
	SELECT budget."organizationId", budget.mode,
	       budget."monthlyLimitMicroUsd"::text AS "monthlyLimitMicroUsd",
	       spent.total::text AS "monthSpendMicroUsd"
	FROM billing_budget budget
	JOIN organization ON organization.id = budget."organizationId"
	CROSS JOIN LATERAL (
		SELECT COALESCE(SUM(spend."amountMicroUsd"), 0) AS total
		FROM ${ORGANIZATION_SPEND_SQL}
		WHERE spend."organizationId" = budget."organizationId"
		  AND spend."spentAt" >= ?
	) spent
	WHERE organization."deletedAt" IS NULL
	  AND spent.total * ? >= budget."monthlyLimitMicroUsd" * budget."warningThresholdBasisPoints"`;

interface BudgetPastWarning {
	organizationId: string;
	mode: BillingBudgetMode;
	monthlyLimitMicroUsd: MicroUsd;
	monthSpendMicroUsd: MicroUsd;
}

type BudgetPastWarningRow = Pick<BudgetPastWarning, 'organizationId' | 'mode'> &
	Record<'monthlyLimitMicroUsd' | 'monthSpendMicroUsd', string>;

function groupedSpend<Row extends { totalMicroUsd: string }>(
	manager: EntityManager,
	organizationId: string,
	from: Date,
	group: { sql: string; name: Exclude<keyof Row, 'totalMicroUsd'> & string }
): Promise<Row[]> {
	return manager.execute<Row[]>(
		`SELECT ${group.sql} AS "${group.name}",
				COALESCE(SUM(spend."amountMicroUsd"), 0)::text AS "totalMicroUsd"
		 FROM ${ORGANIZATION_SPEND_SQL}
		 WHERE spend."organizationId" = ? AND spend."spentAt" >= ?
		 GROUP BY 1
		 ORDER BY 1 ASC`,
		[organizationId, from]
	);
}

export async function organizationMonthSpend(
	manager: EntityManager,
	organizationId: string,
	monthStart: Date
): Promise<MicroUsd> {
	const [row] = await manager.execute<{ total: string }[]>(
		`SELECT COALESCE(SUM(spend."amountMicroUsd"), 0)::text AS total
		 FROM ${ORGANIZATION_SPEND_SQL}
		 WHERE spend."organizationId" = ? AND spend."spentAt" >= ?`,
		[organizationId, monthStart]
	);
	return row ? MicroUsd.parse(row.total) : MicroUsd.ZERO;
}

export function monthlyCosts(
	manager: EntityManager,
	organizationId: string,
	from: Date
): Promise<BillingMonthlyCostDto[]> {
	return groupedSpend<BillingMonthlyCostDto>(manager, organizationId, from, {
		sql: UTC_MONTH_SQL,
		name: 'month',
	});
}

export function dailyCosts(
	manager: EntityManager,
	organizationId: string,
	monthStart: Date
): Promise<BillingDailyCostDto[]> {
	return groupedSpend<BillingDailyCostDto>(
		manager,
		organizationId,
		monthStart,
		{ sql: UTC_DAY_SQL, name: 'date' }
	);
}

export async function budgetsPastWarning(
	manager: EntityManager,
	monthStart: Date
): Promise<BudgetPastWarning[]> {
	const rows = await manager.execute<BudgetPastWarningRow[]>(
		BUDGETS_PAST_WARNING_SQL,
		[monthStart, BASIS_POINTS_SCALE]
	);
	return rows.map((row) => ({
		...row,
		monthlyLimitMicroUsd: MicroUsd.parse(row.monthlyLimitMicroUsd),
		monthSpendMicroUsd: MicroUsd.parse(row.monthSpendMicroUsd),
	}));
}
