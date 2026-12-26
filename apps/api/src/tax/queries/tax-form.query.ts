/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { TAX_RECIPIENT_FIELDS } from '../constants/tax-recipient.constants';
import { HostTaxForm } from '../entities/host-tax-form.entity';
import type { TaxRecipientSnapshot } from '../types/tax-recipient.types';

const ELECTRONIC_DELIVERY =
	'electronicDelivery' satisfies keyof TaxRecipientSnapshot;

const NEWEST_FIRST_SQL = 'form."signedAt" DESC, form.id DESC';

export const ELECTRONIC_DELIVERY_SQL = `COALESCE((tax_year.recipient->>'${ELECTRONIC_DELIVERY}')::boolean, false)`;

export const CURRENT_TAX_FORMS_SQL = `SELECT DISTINCT ON (form."organizationId") form.*
	FROM host_tax_form form
	ORDER BY form."organizationId", ${NEWEST_FIRST_SQL}`;

export const currentTaxFormSql = (
	organizationIdSql: string
) => `SELECT form.* FROM host_tax_form form
	WHERE form."organizationId" = ${organizationIdSql}
	ORDER BY ${NEWEST_FIRST_SQL} LIMIT 1`;

export const TAX_FORM_CLAIMS_SQL = `SELECT current.id, current."organizationId", current."tinCiphertext", current."tinFingerprint",
		CASE WHEN current."invalidatedAt" IS NULL THEN current."usPerson" END AS claim,
		jsonb_build_object(${[
			...TAX_RECIPIENT_FIELDS.map((field) => `'${field}', current."${field}"`),
			`'${ELECTRONIC_DELIVERY}', current."electronicDeliveryConsentAt" IS NOT NULL`,
		].join(', ')}) AS recipient
	FROM (${CURRENT_TAX_FORMS_SQL}) current`;

export const KEEPS_US_FORM_SQL =
	'tax_year."usPerson" IS TRUE AND form.claim IS NOT TRUE';

export async function taxForms(
	manager: EntityManager,
	organizationId: string
): Promise<HostTaxForm[]> {
	return manager.find(
		HostTaxForm,
		{ organizationId },
		{ orderBy: { signedAt: 'desc', id: 'desc' } }
	);
}

export async function currentTaxForm(
	manager: EntityManager,
	organizationId: string
): Promise<HostTaxForm | null> {
	const [form] = await manager.find(
		HostTaxForm,
		{ organizationId },
		{ orderBy: { signedAt: 'desc', id: 'desc' }, limit: 1 }
	);
	return form ?? null;
}

export async function invalidateCurrentTaxForm(
	manager: EntityManager,
	organizationId: string,
	now: Date
): Promise<string | null> {
	const rows = await manager.execute<{ id: string }[]>(
		`UPDATE host_tax_form target SET "invalidatedAt" = ?
		 FROM (${currentTaxFormSql('?::uuid')}) current
		 WHERE target.id = current.id AND target."invalidatedAt" IS NULL
		 RETURNING target.id`,
		[now, organizationId]
	);
	return rows[0]?.id ?? null;
}
