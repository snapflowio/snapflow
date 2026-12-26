/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { TaxProfileStatus } from '../enums/tax-profile-status.enum';
import { CURRENT_TAX_FORMS_SQL } from './tax-form.query';

export async function requestTaxForm(
	manager: EntityManager,
	organizationId: string,
	year: number,
	now: Date
): Promise<boolean> {
	const rows = await manager.execute<{ organizationId: string }[]>(
		`INSERT INTO host_tax_profile ("organizationId", status, "requestedAt")
		 VALUES (?, ?, ?)
		 ON CONFLICT ("organizationId") DO UPDATE SET status = EXCLUDED.status, "requestedAt" = EXCLUDED."requestedAt", "updatedAt" = now()
		 WHERE host_tax_profile.status = ?
		 RETURNING "organizationId"`,
		[organizationId, TaxProfileStatus.REQUESTED, now, TaxProfileStatus.NONE]
	);
	if (rows.length === 0) return false;
	await manager.execute(
		`UPDATE host_tax_year SET "formRequestedAt" = ?
		 WHERE "organizationId" = ? AND year = ? AND "formRequestedAt" IS NULL`,
		[now, organizationId, year]
	);
	return true;
}

export async function markTaxFormSubmitted(
	manager: EntityManager,
	organizationId: string
): Promise<void> {
	await manager.execute(
		`INSERT INTO host_tax_profile ("organizationId", status)
		 VALUES (?, ?)
		 ON CONFLICT ("organizationId") DO UPDATE SET status = EXCLUDED.status, "updatedAt" = now()`,
		[organizationId, TaxProfileStatus.SUBMITTED]
	);
}

export async function expireTaxForms(
	manager: EntityManager,
	now: Date
): Promise<string[]> {
	const rows = await manager.execute<{ organizationId: string }[]>(
		`UPDATE host_tax_profile profile SET status = ?, "updatedAt" = now()
		 FROM (${CURRENT_TAX_FORMS_SQL}) form
		 WHERE form."organizationId" = profile."organizationId"
		   AND profile.status = ? AND form."expiresAt" <= ?
		 RETURNING profile."organizationId"`,
		[TaxProfileStatus.EXPIRED, TaxProfileStatus.SUBMITTED, now]
	);
	return rows.map(({ organizationId }) => organizationId);
}

export async function markTaxFormInvalid(
	manager: EntityManager,
	organizationId: string
): Promise<boolean> {
	const rows = await manager.execute<{ organizationId: string }[]>(
		`UPDATE host_tax_profile SET status = ?, "updatedAt" = now()
		 WHERE "organizationId" = ? AND status IN (?, ?)
		 RETURNING "organizationId"`,
		[
			TaxProfileStatus.INVALID,
			organizationId,
			TaxProfileStatus.SUBMITTED,
			TaxProfileStatus.EXPIRED,
		]
	);
	return rows.length > 0;
}
