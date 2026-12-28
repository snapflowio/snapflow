/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { CustomerType } from '@snapflow/schemas/billing/constants/customer-type.constants';
import { CustomerRefundStatus } from '../../settlement/enums/refunds/customer-refund-status.enum';
import { BillingEvidenceStatus } from '../constants/billing.constants';
import {
	EFFECTIVE_BILLING_LINE_AMOUNT_SQL,
	EFFECTIVE_BILLING_LINE_TAX_SQL,
	STORAGE_CHARGE_TAX_SQL,
} from '../utils/line-item/billing-line-query.util';

export interface ReceiptConsumptionTaxRow {
	country: string;
	rateBasisPoints: number;
	taxMicroUsd: string;
	refundedTaxMicroUsd: string;
}

export interface QuarterConsumptionTaxRow {
	quarter: string;
	country: string;
	rateBasisPoints: number;
	netMicroUsd: string;
	taxMicroUsd: string;
	customers: number;
}

export interface ConsumerRevenueRow {
	country: string;
	region: string | null;
	netMicroUsd: string;
}

const SETTLED_LINE_SQL = `line."evidenceStatus" = '${BillingEvidenceStatus.CORROBORATED}'`;

const QUARTER_SQL = `to_char(sale."taxedAt" AT TIME ZONE 'UTC', 'YYYY"-Q"Q')`;

const TAXED_SALES_SQL = `(
	SELECT line."customerOrganizationId" AS "organizationId",
		line."taxCountry"::text AS country,
		line."taxRateBasisPoints" AS "rateBasisPoints",
		line."periodEnd" AS "taxedAt",
		${EFFECTIVE_BILLING_LINE_AMOUNT_SQL} AS net,
		${EFFECTIVE_BILLING_LINE_TAX_SQL} AS tax,
		0 AS "refundedTax"
	FROM billing_line_item line
	WHERE line."taxCountry" IS NOT NULL AND ${SETTLED_LINE_SQL}
	UNION ALL
	SELECT charge."organizationId", charge."taxCountry"::text,
		charge."taxRateBasisPoints", charge."serviceHour",
		charge."amountMicroUsd", ${STORAGE_CHARGE_TAX_SQL}, 0
	FROM storage_charge charge
	WHERE charge."taxCountry" IS NOT NULL
	UNION ALL
	SELECT refund."customerOrganizationId", part.country, part."rateBasisPoints",
		refund."paidAt", -part."netMicroUsd"::numeric, 0, part."taxMicroUsd"::numeric
	FROM customer_refund refund
	CROSS JOIN LATERAL jsonb_to_recordset(refund."consumptionTaxes") AS part(
		country text, "rateBasisPoints" integer, "netMicroUsd" text, "taxMicroUsd" text
	)
	WHERE refund.status = '${CustomerRefundStatus.PAID}'
) sale`;

const UNTAXED_SALES_SQL = `(
	SELECT line."customerOrganizationId" AS "organizationId",
		line."customerType" AS "customerType",
		line."customerCountry"::text AS country,
		line."periodEnd" AS "soldAt",
		${EFFECTIVE_BILLING_LINE_AMOUNT_SQL} AS net
	FROM billing_line_item line
	WHERE line."taxCountry" IS NULL AND ${SETTLED_LINE_SQL}
	UNION ALL
	SELECT charge."organizationId", charge."customerType",
		charge."customerCountry"::text, charge."serviceHour", charge."amountMicroUsd"
	FROM storage_charge charge
	WHERE charge."taxCountry" IS NULL AND charge."amountMicroUsd" > 0
) sale`;

export function receiptConsumptionTaxes(
	manager: EntityManager,
	organizationId: string,
	from: Date,
	to: Date
): Promise<ReceiptConsumptionTaxRow[]> {
	return manager.execute<ReceiptConsumptionTaxRow[]>(
		`SELECT sale.country, sale."rateBasisPoints",
			SUM(sale.tax)::text AS "taxMicroUsd",
			SUM(sale."refundedTax")::text AS "refundedTaxMicroUsd"
		FROM ${TAXED_SALES_SQL}
		WHERE sale."organizationId" = ?
		  AND sale."taxedAt" >= ? AND sale."taxedAt" < ?
		GROUP BY sale.country, sale."rateBasisPoints"
		ORDER BY sale.country, sale."rateBasisPoints"`,
		[organizationId, from, to]
	);
}

export async function reverseChargedInPeriod(
	manager: EntityManager,
	organizationId: string,
	from: Date,
	to: Date,
	taxingCountries: readonly string[]
): Promise<boolean> {
	const [row] = await manager.execute<{ reverseCharged: boolean }[]>(
		`SELECT EXISTS (
			SELECT 1 FROM ${UNTAXED_SALES_SQL}
			WHERE sale."organizationId" = ?
			  AND sale."soldAt" >= ? AND sale."soldAt" < ?
			  AND sale."customerType" = ?
			  AND sale.country IN (?)
			  AND sale.net > 0
		) AS "reverseCharged"`,
		[organizationId, from, to, CustomerType.BUSINESS, [...taxingCountries]]
	);
	if (!row) throw new Error('The reverse charge query returned no row');
	return row.reverseCharged;
}

export function consumptionTaxByQuarter(
	manager: EntityManager,
	from: Date,
	to: Date
): Promise<QuarterConsumptionTaxRow[]> {
	return manager.execute<QuarterConsumptionTaxRow[]>(
		`SELECT ${QUARTER_SQL} AS quarter, sale.country, sale."rateBasisPoints",
			SUM(sale.net)::text AS "netMicroUsd",
			SUM(sale.tax - sale."refundedTax")::text AS "taxMicroUsd",
			COUNT(DISTINCT sale."organizationId")::int AS customers
		FROM ${TAXED_SALES_SQL}
		WHERE sale."taxedAt" >= ? AND sale."taxedAt" < ?
		GROUP BY 1, sale.country, sale."rateBasisPoints"
		ORDER BY 1, sale.country, sale."rateBasisPoints"`,
		[from, to]
	);
}

export async function pendingTaxedCharges(
	manager: EntityManager,
	before: Date
): Promise<boolean> {
	const [row] = await manager.execute<{ pending: boolean }[]>(
		`SELECT EXISTS (
			SELECT 1 FROM billing_line_item line
			WHERE line."taxCountry" IS NOT NULL
			  AND line."evidenceStatus" = ?
			  AND line."periodEnd" < ?
		) AS pending`,
		[BillingEvidenceStatus.PENDING, before]
	);
	if (!row) throw new Error('The pending charges query returned no row');
	return row.pending;
}

export function untaxedConsumerRevenue(
	manager: EntityManager,
	from: Date,
	to: Date
): Promise<ConsumerRevenueRow[]> {
	return manager.execute<ConsumerRevenueRow[]>(
		`SELECT sale.country,
			COALESCE(profile.region, profile."ipRegionAtDeclaration") AS region,
			SUM(sale.net)::text AS "netMicroUsd"
		FROM ${UNTAXED_SALES_SQL}
		LEFT JOIN billing_profile profile
			ON profile."organizationId" = sale."organizationId"
			AND profile.country = sale.country
		WHERE sale."customerType" = ?
		  AND sale."soldAt" >= ? AND sale."soldAt" < ?
		GROUP BY sale.country, COALESCE(profile.region, profile."ipRegionAtDeclaration")
		ORDER BY sale.country, region`,
		[CustomerType.CONSUMER, from, to]
	);
}
