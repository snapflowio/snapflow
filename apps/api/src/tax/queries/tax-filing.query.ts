/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { User } from '../../user/entities/user.entity';
import { HostTaxFiling } from '../entities/host-tax-filing.entity';
import { TaxFilingKind } from '../enums/tax-filing-kind.enum';

const NO_AMOUNT = '0';

const LATEST_FILING_SQL = `SELECT filing.id
	FROM host_tax_filing filing
	WHERE filing."organizationId" = tax_year."organizationId" AND filing.year = tax_year.year
	  AND NOT EXISTS (SELECT 1 FROM host_tax_filing later WHERE later."correctsFilingId" = filing.id)`;

export interface TaxFilingRecord {
	kind: TaxFilingKind;
	recordedByUserId: string;
	note: string | null;
}

export async function recordTaxFilings(
	manager: EntityManager,
	year: number,
	organizationIds: readonly string[],
	record: TaxFilingRecord
): Promise<void> {
	if (organizationIds.length === 0) return;
	await manager.execute(
		`INSERT INTO host_tax_filing ("organizationId", year, "correctsFilingId", kind, "informationReturn",
			"postedMicroUsd", "reducedMicroUsd", recipient, "recipientTinCiphertext", "recipientTinFingerprint",
			"filingReference", "filedAt", "recordedByUserId", note)
		 SELECT tax_year."organizationId", tax_year.year, (${LATEST_FILING_SQL}), ?,
			tax_year."informationReturn", tax_year."postedMicroUsd", tax_year."reducedMicroUsd",
			tax_year.recipient, tax_year."recipientTinCiphertext", tax_year."recipientTinFingerprint",
			tax_year."filingReference", tax_year."filedAt", ?, ?
		 FROM host_tax_year tax_year
		 WHERE tax_year.year = ? AND tax_year."organizationId" IN (?)`,
		[
			record.kind,
			record.recordedByUserId,
			record.note,
			year,
			[...new Set(organizationIds)],
		]
	);
}

export interface VoidedTaxFiling {
	filingReference: string;
	filedAt: Date;
	recordedByUserId: string;
}

export async function recordVoidedTaxFiling(
	manager: EntityManager,
	voided: HostTaxFiling,
	record: VoidedTaxFiling
): Promise<void> {
	manager.create(HostTaxFiling, {
		organizationId: voided.organizationId,
		year: voided.year,
		correctsFilingId: voided.id,
		kind: TaxFilingKind.CORRECTION,
		informationReturn: voided.informationReturn,
		postedMicroUsd: NO_AMOUNT,
		reducedMicroUsd: NO_AMOUNT,
		recipient: voided.recipient,
		recipientTinCiphertext: voided.recipientTinCiphertext,
		recipientTinFingerprint: voided.recipientTinFingerprint,
		filingReference: record.filingReference,
		filedAt: record.filedAt,
		recordedByUserId: record.recordedByUserId,
		note: null,
	});
	await manager.flush();
}

function filingChains(filings: readonly HostTaxFiling[]): HostTaxFiling[] {
	const successors = new Map(
		filings.map((filing) => [filing.correctsFilingId, filing])
	);
	return filings
		.filter(({ correctsFilingId }) => correctsFilingId === null)
		.flatMap((original) => {
			const chain = [original];
			for (
				let next = successors.get(original.id);
				next;
				next = successors.get(next.id)
			) {
				chain.push(next);
			}
			return chain;
		});
}

export async function latestTaxFiling(
	manager: EntityManager,
	organizationId: string,
	year: number
): Promise<HostTaxFiling | null> {
	const filings = await manager.find(HostTaxFiling, { organizationId, year });
	return filingChains(filings).at(-1) ?? null;
}

export async function taxFilings(
	manager: EntityManager,
	year: number,
	organizationIds?: readonly string[]
): Promise<HostTaxFiling[]> {
	if (organizationIds?.length === 0) return [];
	return filingChains(
		await manager.find(HostTaxFiling, {
			year,
			...(organizationIds
				? { organizationId: { $in: [...organizationIds] } }
				: {}),
		})
	);
}

export async function taxFilingRecorders(
	manager: EntityManager,
	filings: readonly HostTaxFiling[]
): Promise<Map<string, string>> {
	const userIds = [
		...new Set(filings.map(({ recordedByUserId }) => recordedByUserId)),
	];
	if (userIds.length === 0) return new Map();
	const users = await manager.find(
		User,
		{ id: { $in: userIds } },
		{ fields: ['email'] }
	);
	return new Map(users.map(({ id, email }) => [id, email]));
}
