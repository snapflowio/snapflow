/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { PostingHeldReason } from '../../settlement/enums/channels/posting-held-reason.enum';
import { EarningsPostingStatus } from '../../settlement/enums/earnings/earnings-posting-status.enum';
import { HOST_REDUCTIONS_TAKEN_SQL } from '../../settlement/queries/earnings/reductions-taken.query';
import { InformationReturn } from '../enums/information-return.enum';
import { TaxFilingStatus } from '../enums/tax-filing-status.enum';
import { TaxProfileStatus } from '../enums/tax-profile-status.enum';
import { type TaxStanding, utcYearRange } from '../utils/tax-gate.util';
import { currentTaxFormSql, ELECTRONIC_DELIVERY_SQL } from './tax-form.query';

const UTC_TIME_ZONE = 'UTC';

interface TaxStandingRow extends Omit<TaxStanding, 'postedMicroUsd'> {
	postedMicroUsd: string;
}

export interface TaxYearRows {
	year: number;
	organizationId: string | null;
}

export const TAX_YEAR_ROWS_SQL = `tax_year.year = ? AND CASE
	WHEN ?::uuid IS NULL THEN tax_year."closedAt" IS NULL
	ELSE tax_year."organizationId" = ?::uuid END`;

export function taxYearRowsParameters(
	rows: TaxYearRows
): (number | string | null)[] {
	return [rows.year, rows.organizationId, rows.organizationId];
}

export async function taxStandings(
	manager: EntityManager,
	organizationIds: readonly string[],
	year: number
): Promise<TaxStanding[]> {
	if (organizationIds.length === 0) return [];
	const { start, end } = utcYearRange(year);
	const rows = await manager.execute<TaxStandingRow[]>(
		`SELECT org.id AS "organizationId", profile.status, form."formKind", form."expiresAt",
			(COALESCE(tax_year."carriedPostedMicroUsd", 0) + COALESCE((
				SELECT SUM(item."amountMicroUsd")
				FROM earnings_posting_item item
				JOIN earnings_posting posting ON posting.id = item."postingId"
				WHERE item."hostOrganizationId" = org.id AND posting.status = ?
				  AND posting."postedAt" >= ? AND posting."postedAt" < ?
			), 0))::text AS "postedMicroUsd"
		 FROM organization org
		 LEFT JOIN host_tax_profile profile ON profile."organizationId" = org.id
		 LEFT JOIN LATERAL (${currentTaxFormSql('org.id')}) form ON true
		 LEFT JOIN host_tax_year tax_year
			ON tax_year."organizationId" = org.id AND tax_year.year = ?
		 WHERE org.id IN (?)`,
		[
			EarningsPostingStatus.CONFIRMED,
			start,
			end,
			year,
			[...new Set(organizationIds)],
		]
	);
	return rows.map((row) => ({
		...row,
		expiresAt: row.expiresAt === null ? null : new Date(row.expiresAt),
		postedMicroUsd: BigInt(row.postedMicroUsd),
	}));
}

export async function refreshTaxYears(
	manager: EntityManager,
	rows: TaxYearRows,
	currentYear: number
): Promise<void> {
	const { year, organizationId } = rows;
	const { start, end } = utcYearRange(year);
	await manager.execute(
		`WITH posted AS (
			SELECT item."hostOrganizationId" AS id, SUM(item."amountMicroUsd") AS amount
			FROM earnings_posting_item item
			JOIN earnings_posting posting ON posting.id = item."postingId"
			WHERE posting.status = ? AND posting."postedAt" >= ? AND posting."postedAt" < ?
			  AND (?::uuid IS NULL OR item."hostOrganizationId" = ?::uuid)
			GROUP BY 1
		), reduced AS (
			SELECT taken.id, taken.amount
			FROM (${HOST_REDUCTIONS_TAKEN_SQL}) taken
			WHERE ?::uuid IS NULL OR taken.id = ?::uuid
		), withdrawn AS (
			SELECT withdrawal."hostOrganizationId" AS id,
				SUM(withdrawal."amountMicroUsd" + withdrawal."relayFeeMicroUsd") AS amount,
				COUNT(*) AS count
			FROM host_withdrawal withdrawal
			WHERE withdrawal."hostOrganizationId" IS NOT NULL
			  AND withdrawal."blockTime" >= ? AND withdrawal."blockTime" < ?
			  AND (?::uuid IS NULL OR withdrawal."hostOrganizationId" = ?::uuid)
			GROUP BY 1
		), held AS (
			SELECT DISTINCT charge."hostOrganizationId" AS id
			FROM payment_channel_charge charge
			WHERE ?::boolean AND charge."postingHeldReason" = ?
		), hosts AS (
			SELECT scoped.id
			FROM (
				SELECT id FROM posted
				UNION SELECT id FROM reduced
				UNION SELECT id FROM withdrawn
				UNION SELECT id FROM held
				UNION SELECT "organizationId" FROM host_tax_year WHERE year = ?
			) scoped
			WHERE ?::uuid IS NULL OR scoped.id = ?::uuid
		)
		INSERT INTO host_tax_year ("organizationId", year, "postedMicroUsd", "reducedMicroUsd", "withdrawnMicroUsd", "withdrawalCount")
		SELECT hosts.id, ?, COALESCE(posted.amount, 0), COALESCE(reduced.amount, 0),
			COALESCE(withdrawn.amount, 0), COALESCE(withdrawn.count, 0)
		FROM hosts
		LEFT JOIN posted ON posted.id = hosts.id
		LEFT JOIN reduced ON reduced.id = hosts.id
		LEFT JOIN withdrawn ON withdrawn.id = hosts.id
		ON CONFLICT ("organizationId", year) DO UPDATE SET
			"postedMicroUsd" = host_tax_year."carriedPostedMicroUsd" + EXCLUDED."postedMicroUsd",
			"reducedMicroUsd" = EXCLUDED."reducedMicroUsd",
			"withdrawnMicroUsd" = host_tax_year."carriedWithdrawnMicroUsd" + EXCLUDED."withdrawnMicroUsd",
			"withdrawalCount" = host_tax_year."carriedWithdrawalCount" + EXCLUDED."withdrawalCount",
			"updatedAt" = now()
		WHERE host_tax_year."closedAt" IS NULL OR ?::uuid IS NOT NULL`,
		[
			EarningsPostingStatus.CONFIRMED,
			start,
			end,
			organizationId,
			organizationId,
			start,
			end,
			organizationId,
			organizationId,
			start,
			end,
			organizationId,
			organizationId,
			year === currentYear,
			PostingHeldReason.TAX_FORM_REQUIRED,
			year,
			organizationId,
			organizationId,
			year,
			organizationId,
		]
	);
}

const NET_EARNINGS_SQL = (alias: string) =>
	`GREATEST(${alias}."postedMicroUsd" - ${alias}."reducedMicroUsd", 0)`;

const TAXPAYER_EARNINGS_SQL = `${NET_EARNINGS_SQL('tax_year')} + CASE WHEN tax_year."usPerson" IS TRUE THEN COALESCE((
		SELECT SUM(${NET_EARNINGS_SQL('peer')})
		FROM host_tax_year peer
		WHERE peer.year = tax_year.year AND peer."usPerson" IS TRUE
		  AND peer."recipientTinFingerprint" = tax_year."recipientTinFingerprint"
		  AND peer."organizationId" <> tax_year."organizationId"
	), 0) ELSE 0 END`;

const TAXPAYER_ROWS_SQL = `tax_year.year = ? AND CASE
	WHEN ?::uuid IS NULL THEN tax_year."closedAt" IS NULL
	ELSE tax_year."organizationId" = ?::uuid OR (tax_year."usPerson" IS TRUE AND tax_year."recipientTinFingerprint" = (
		SELECT own."recipientTinFingerprint"
		FROM host_tax_year own
		WHERE own."organizationId" = ?::uuid AND own.year = tax_year.year AND own."usPerson" IS TRUE
	)) END`;

export async function markReportable(
	manager: EntityManager,
	rows: TaxYearRows,
	thresholdMicroUsd: bigint,
	informationReturn: InformationReturn
): Promise<string[]> {
	const marked = await manager.execute<
		{ organizationId: string; copyDue: boolean }[]
	>(
		`UPDATE host_tax_year tax_year SET
			reportable = flags.reportable,
			"informationReturn" = CASE
				WHEN flags.reportable AND tax_year."informationReturn" = ? THEN ?
				WHEN NOT flags.reportable THEN ?
				ELSE tax_year."informationReturn" END,
			"filingStatus" = CASE
				WHEN flags.reportable AND tax_year."filingStatus" = ? THEN ?
				WHEN NOT flags.reportable THEN ?
				ELSE tax_year."filingStatus" END
		 FROM (
			SELECT tax_year."organizationId", tax_year.reportable AS was,
				tax_year."filingStatus" IN (?, ?)
				OR (COALESCE(tax_year."usPerson", true)
					AND ${TAXPAYER_EARNINGS_SQL} >= ?) AS reportable
			FROM host_tax_year tax_year
			WHERE ${TAXPAYER_ROWS_SQL}
		 ) flags
		 WHERE tax_year."organizationId" = flags."organizationId" AND tax_year.year = ?
		 RETURNING tax_year."organizationId",
			flags.reportable AND NOT flags.was AND tax_year."closedAt" IS NOT NULL
				AND ${ELECTRONIC_DELIVERY_SQL} AS "copyDue"`,
		[
			InformationReturn.NONE,
			informationReturn,
			InformationReturn.NONE,
			TaxFilingStatus.NONE,
			TaxFilingStatus.READY,
			TaxFilingStatus.NONE,
			TaxFilingStatus.FILED,
			TaxFilingStatus.CORRECTED,
			thresholdMicroUsd.toString(),
			rows.year,
			rows.organizationId,
			rows.organizationId,
			rows.organizationId,
			rows.year,
		]
	);
	return marked
		.filter(({ copyDue }) => copyDue)
		.map(({ organizationId }) => organizationId);
}

const UTC_YEAR_SQL = (timestampSql: string) =>
	`EXTRACT(YEAR FROM ${timestampSql} AT TIME ZONE '${UTC_TIME_ZONE}')::int`;

export async function purgeableTaxOrganizations(
	manager: EntityManager,
	currentYear: number,
	retentionYears: number
): Promise<string[]> {
	const rows = await manager.execute<{ organizationId: string }[]>(
		`SELECT org.id AS "organizationId"
		 FROM organization org
		 WHERE (EXISTS (SELECT 1 FROM host_tax_profile profile WHERE profile."organizationId" = org.id)
			 OR EXISTS (SELECT 1 FROM host_tax_form form WHERE form."organizationId" = org.id)
			 OR EXISTS (SELECT 1 FROM host_tax_year tax_year WHERE tax_year."organizationId" = org.id))
		   AND NOT EXISTS (SELECT 1 FROM sanctions_case sanctions WHERE sanctions."organizationId" = org.id)
		   AND GREATEST(
			(SELECT MAX(tax_year.year) FROM host_tax_year tax_year WHERE tax_year."organizationId" = org.id),
			(SELECT MAX(${UTC_YEAR_SQL('form."signedAt"')})
			 FROM host_tax_form form WHERE form."organizationId" = org.id),
			(SELECT ${UTC_YEAR_SQL('profile."updatedAt"')}
			 FROM host_tax_profile profile WHERE profile."organizationId" = org.id),
			(SELECT MAX(${UTC_YEAR_SQL('filing."filedAt"')})
			 FROM host_tax_filing filing WHERE filing."organizationId" = org.id)
		   ) + ? < ?`,
		[retentionYears, currentYear]
	);
	return rows.map(({ organizationId }) => organizationId);
}

export async function markPostingHeld(
	manager: EntityManager,
	organizationId: string,
	year: number,
	now: Date
): Promise<boolean> {
	const rows = await manager.execute<{ organizationId: string }[]>(
		`INSERT INTO host_tax_year ("organizationId", year, "postingHeldAt")
		 VALUES (?, ?, ?)
		 ON CONFLICT ("organizationId", year) DO UPDATE SET "postingHeldAt" = EXCLUDED."postingHeldAt"
		 WHERE host_tax_year."postingHeldAt" IS NULL
		 RETURNING "organizationId"`,
		[organizationId, year, now]
	);
	return rows.length > 0;
}

export async function unrequestedTaxYears(
	manager: EntityManager,
	year: number
): Promise<string[]> {
	const rows = await manager.execute<{ organizationId: string }[]>(
		`SELECT tax_year."organizationId"
		 FROM host_tax_year tax_year
		 LEFT JOIN host_tax_profile profile ON profile."organizationId" = tax_year."organizationId"
		 WHERE tax_year.year = ? AND COALESCE(profile.status, ?) = ?`,
		[year, TaxProfileStatus.NONE, TaxProfileStatus.NONE]
	);
	return rows.map(({ organizationId }) => organizationId);
}
