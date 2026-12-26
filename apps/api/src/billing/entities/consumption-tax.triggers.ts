/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TriggerDef } from '@mikro-orm/core';

export function consumptionTaxRecordInsertOnlyTrigger(userColumn: string) {
	return {
		name: 'consumption_tax_insert_only',
		timing: 'before',
		events: ['update', 'delete'],
		body: `
		if TG_OP = 'UPDATE' and NEW."${userColumn}" is null
			and to_jsonb(NEW) - '${userColumn}' = to_jsonb(OLD) - '${userColumn}' then
			return NEW;
		end if;
		raise exception 'Consumption tax filings and remittances are insert-only; a remittance is undone by a reversing row.'
			using errcode = 'integrity_constraint_violation';
	`,
	} as const satisfies TriggerDef;
}
