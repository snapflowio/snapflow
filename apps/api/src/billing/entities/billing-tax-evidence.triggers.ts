/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TriggerDef } from '@mikro-orm/core';
import { AUDIT_LOG_RETENTION_SETTING } from '../../audit/entities/audit-log.triggers';

export const BILLING_TAX_EVIDENCE_TABLE = 'billing_tax_evidence';

export const BILLING_TAX_FACT_COLUMNS = [
	'customerType',
	'country',
	'declaredCountry',
	'ipCountryAtDeclaration',
	'ipRegionAtDeclaration',
	'declaredAt',
	'taxIdCiphertext',
	'vatIdValidatedAt',
	'vatIdConfirmedAt',
	'vatIdValidationName',
	'vatIdRejectedAt',
] as const;

const columnList = (prefix: string) =>
	BILLING_TAX_FACT_COLUMNS.map((column) => `${prefix}"${column}"`).join(', ');

export const BILLING_TAX_EVIDENCE_RECORD_TRIGGER = {
	name: 'billing_profile_tax_evidence',
	timing: 'after',
	events: ['insert', 'update'],
	body: `
		if TG_OP = 'INSERT' or (${columnList('NEW.')}) is distinct from (${columnList('OLD.')}) then
			insert into "${BILLING_TAX_EVIDENCE_TABLE}" ("organizationId", ${columnList('')}, "recordedAt")
			values (NEW."organizationId", ${columnList('NEW.')}, clock_timestamp());
		end if;
		return null;
	`,
} as const satisfies TriggerDef;

export const BILLING_TAX_EVIDENCE_INSERT_ONLY_TRIGGER = {
	name: 'billing_tax_evidence_insert_only',
	timing: 'before',
	events: ['update', 'delete'],
	body: `
		if TG_OP = 'DELETE' and current_setting('${AUDIT_LOG_RETENTION_SETTING.name}', true) = '${AUDIT_LOG_RETENTION_SETTING.value}' then
			return OLD;
		end if;
		raise exception 'Billing tax evidence is insert-only; a change of the billing details adds a row.'
			using errcode = 'integrity_constraint_violation';
	`,
} as const satisfies TriggerDef;
