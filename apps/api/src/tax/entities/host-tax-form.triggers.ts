/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TriggerDef } from '@mikro-orm/core';
import { BILLING_LEDGER_RETENTION_SETTING } from '../../billing/entities/billing-ledger.triggers';

export const TAX_FORM_INVALIDATED_COLUMN = 'invalidatedAt';

export const HOST_TAX_FORM_IMMUTABLE_TRIGGER = {
	name: 'host_tax_form_immutable',
	timing: 'before',
	events: ['update', 'delete'],
	body: `
		if TG_OP = 'DELETE' and current_setting('${BILLING_LEDGER_RETENTION_SETTING.name}', true) = '${BILLING_LEDGER_RETENTION_SETTING.value}' then
			return OLD;
		end if;
		if TG_OP = 'UPDATE' and OLD."${TAX_FORM_INVALIDATED_COLUMN}" is null and NEW."${TAX_FORM_INVALIDATED_COLUMN}" is not null
			and to_jsonb(NEW) - '${TAX_FORM_INVALIDATED_COLUMN}' = to_jsonb(OLD) - '${TAX_FORM_INVALIDATED_COLUMN}' then
			return NEW;
		end if;
		raise exception 'A signed tax form is a record; a new signature is a new form.'
			using errcode = 'integrity_constraint_violation';
	`,
} as const satisfies TriggerDef;
