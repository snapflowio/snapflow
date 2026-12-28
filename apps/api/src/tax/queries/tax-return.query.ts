/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type LockMode, raw } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { HostTaxYear } from '../entities/host-tax-year.entity';
import { TaxFilingStatus } from '../enums/tax-filing-status.enum';
import {
	ELECTRONIC_DELIVERY_SQL,
	KEEPS_US_FORM_SQL,
	TAX_FORM_CLAIMS_SQL,
} from './tax-form.query';
import {
	TAX_YEAR_ROWS_SQL,
	type TaxYearRows,
	taxYearRowsParameters,
} from './tax-year.query';

const UNFILED_SQL = `tax_year."filingStatus" NOT IN (${sqlValueList([
	TaxFilingStatus.FILED,
	TaxFilingStatus.CORRECTED,
])})`;

export const CaptureScope = {
	UNFILED: 'unfiled',
	PAST_UNFILED: 'past-unfiled',
	CORRECTION: 'correction',
} as const;

export type CaptureScope = (typeof CaptureScope)[keyof typeof CaptureScope];

const CAPTURE_SCOPE_SQL: Record<CaptureScope, string> = {
	[CaptureScope.UNFILED]: UNFILED_SQL,
	[CaptureScope.PAST_UNFILED]: `${UNFILED_SQL} AND (
		tax_year.recipient IS NULL
		OR tax_year."usPerson" IS NOT DISTINCT FROM form.claim
		OR (tax_year."usPerson" IS NULL AND form.claim IS TRUE))`,
	[CaptureScope.CORRECTION]: 'true',
};

export async function captureTaxYearForms(
	manager: EntityManager,
	rows: TaxYearRows,
	scope: CaptureScope
): Promise<void> {
	await manager.execute(
		`UPDATE host_tax_year tax_year SET
			"usPerson" = CASE WHEN tax_year."usPerson" IS TRUE THEN true ELSE form.claim END,
			recipient = CASE WHEN ${KEEPS_US_FORM_SQL}
				THEN tax_year.recipient ELSE form.recipient END,
			"recipientTinCiphertext" = CASE WHEN ${KEEPS_US_FORM_SQL}
				THEN tax_year."recipientTinCiphertext" ELSE form."tinCiphertext" END,
			"recipientTinFingerprint" = CASE WHEN ${KEEPS_US_FORM_SQL}
				THEN tax_year."recipientTinFingerprint" ELSE form."tinFingerprint" END,
			"recipientFormId" = CASE WHEN ${KEEPS_US_FORM_SQL}
				THEN tax_year."recipientFormId" ELSE form.id END,
			"updatedAt" = now()
		 FROM (${TAX_FORM_CLAIMS_SQL}) form
		 WHERE form."organizationId" = tax_year."organizationId" AND ${TAX_YEAR_ROWS_SQL}
		   AND ${CAPTURE_SCOPE_SQL[scope]}`,
		taxYearRowsParameters(rows)
	);
}

export async function closeTaxYear(
	manager: EntityManager,
	year: number,
	now: Date
): Promise<string[]> {
	const rows = await manager.execute<
		{ organizationId: string; notify: boolean }[]
	>(
		`UPDATE host_tax_year tax_year SET "closedAt" = ?, "updatedAt" = now()
		 WHERE tax_year.year = ? AND tax_year."closedAt" IS NULL
		 RETURNING tax_year."organizationId",
			tax_year.reportable AND ${ELECTRONIC_DELIVERY_SQL} AS notify`,
		[now, year]
	);
	return rows
		.filter(({ notify }) => notify)
		.map(({ organizationId }) => organizationId);
}

export interface TaxRecipientState {
	deleted: boolean;
	newerForm: boolean;
}

export async function taxRecipientStates(
	manager: EntityManager,
	year: number
): Promise<Map<string, TaxRecipientState>> {
	const rows = await manager.execute<
		({ organizationId: string } & TaxRecipientState)[]
	>(
		`SELECT tax_year."organizationId",
			org."deletedAt" IS NOT NULL AS deleted,
			form.id IS NOT NULL AND form.id IS DISTINCT FROM tax_year."recipientFormId"
				AND NOT (${KEEPS_US_FORM_SQL}) AS "newerForm"
		 FROM host_tax_year tax_year
		 JOIN organization org ON org.id = tax_year."organizationId"
		 LEFT JOIN (${TAX_FORM_CLAIMS_SQL}) form ON form."organizationId" = tax_year."organizationId"
		 WHERE tax_year.year = ?`,
		[year]
	);
	return new Map(
		rows.map(({ organizationId, deleted, newerForm }) => [
			organizationId,
			{ deleted, newerForm },
		])
	);
}

export async function taxYearRecipients(
	manager: EntityManager,
	year: number,
	thresholdMicroUsd: bigint
): Promise<HostTaxYear[]> {
	const rows = await manager.find(HostTaxYear, {
		year,
		$or: [
			{ reportable: true },
			{
				[raw(
					(alias: string) =>
						`${alias}."postedMicroUsd" - ${alias}."reducedMicroUsd"`
				)]: { $gte: thresholdMicroUsd.toString() },
			},
		],
	});
	return rows.sort(byRecipientName);
}

function byRecipientName(left: HostTaxYear, right: HostTaxYear): number {
	const leftKey = `${left.recipient?.legalName ?? ''}\n${left.organizationId}`;
	const rightKey = `${right.recipient?.legalName ?? ''}\n${right.organizationId}`;
	if (leftKey === rightKey) return 0;
	return leftKey < rightKey ? -1 : 1;
}

export async function taxReturns(
	manager: EntityManager,
	year: number,
	lockMode?: LockMode.PESSIMISTIC_WRITE
): Promise<HostTaxYear[]> {
	const rows = await manager.find(
		HostTaxYear,
		{ year, reportable: true },
		{ lockMode }
	);
	return rows.sort(byRecipientName);
}

export function taxReturn(
	manager: EntityManager,
	organizationId: string,
	year: number,
	lockMode?: LockMode.PESSIMISTIC_WRITE
): Promise<HostTaxYear | null> {
	return manager.findOne(
		HostTaxYear,
		{ organizationId, year, reportable: true },
		{ lockMode }
	);
}

export async function recipientCopyYears(
	manager: EntityManager,
	organizationId: string
): Promise<number[]> {
	const rows = await manager.find(
		HostTaxYear,
		{ organizationId, reportable: true, closedAt: { $ne: null } },
		{ fields: ['year'], orderBy: { year: 'desc' } }
	);
	return rows.map(({ year }) => year);
}
