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
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { TaxFilingKind } from '../enums/tax-filing-kind.enum';
import { TaxFilingStatus } from '../enums/tax-filing-status.enum';

const FILED_STATUSES = sqlValueList([
	TaxFilingStatus.FILED,
	TaxFilingStatus.CORRECTED,
]);

const FILED_GUARD_FUNCTION = 'host_tax_year_filed_guard_fn';

const FILING_CHAIN_GUARD_FUNCTION = 'host_tax_filing_chain_guard_fn';

export const HOST_TAX_FILING_IMMUTABLE_TRIGGER = {
	name: 'host_tax_filing_immutable',
	timing: 'before',
	events: ['update', 'delete'],
	body: `
		if TG_OP = 'DELETE' and current_setting('${BILLING_LEDGER_RETENTION_SETTING.name}', true) = '${BILLING_LEDGER_RETENTION_SETTING.value}' then
			return OLD;
		end if;
		raise exception 'Filed tax returns are immutable; file a correction.'
			using errcode = 'integrity_constraint_violation';
	`,
} as const satisfies TriggerDef;

export const HOST_TAX_FILING_CHAIN_GUARD_TRIGGER = {
	name: 'host_tax_filing_chain_guard',
	timing: 'before',
	events: ['insert'],
	expression: `
create or replace function "${FILING_CHAIN_GUARD_FUNCTION}"() returns trigger as $$
declare
	superseded "host_tax_filing"%rowtype;
begin
	if NEW."correctsFilingId" is null then
		return NEW;
	end if;
	select * into superseded from "host_tax_filing" filing where filing.id = NEW."correctsFilingId";
	if not found or superseded."organizationId" <> NEW."organizationId" or superseded.year <> NEW.year then
		raise exception 'A tax filing can only supersede a filing of the same organization and year.'
			using errcode = 'integrity_constraint_violation';
	end if;
	if NEW.kind = '${TaxFilingKind.REFERENCE_AMENDMENT}' and not (
		NEW."informationReturn" = superseded."informationReturn"
		and NEW."postedMicroUsd" = superseded."postedMicroUsd"
		and NEW."reducedMicroUsd" = superseded."reducedMicroUsd"
		and NEW.recipient is not distinct from superseded.recipient
		and NEW."recipientTinCiphertext" is not distinct from superseded."recipientTinCiphertext"
		and NEW."recipientTinFingerprint" is not distinct from superseded."recipientTinFingerprint"
		and NEW."filedAt" = superseded."filedAt"
		and NEW."filingReference" <> superseded."filingReference"
	) then
		raise exception 'A receipt amendment of organization % for % may change the filing reference only; file a correction for anything else.', NEW."organizationId", NEW.year
			using errcode = 'integrity_constraint_violation';
	end if;
	if NEW.kind = '${TaxFilingKind.CORRECTION}' and NEW."informationReturn" <> superseded."informationReturn" then
		raise exception 'A corrected return of organization % for % stays on the form of the filing it corrects; a return filed on the wrong form is corrected to zero on that form and replaced by a return on the right form.', NEW."organizationId", NEW.year
			using errcode = 'integrity_constraint_violation';
	end if;
	if NEW.kind = '${TaxFilingKind.REPLACEMENT}' and not (
		superseded.kind = '${TaxFilingKind.CORRECTION}'
		and superseded."postedMicroUsd" = 0
		and superseded."reducedMicroUsd" = 0
		and NEW."informationReturn" <> superseded."informationReturn"
	) then
		raise exception 'A replacement return of organization % for % follows a correction to zero on another form only.', NEW."organizationId", NEW.year
			using errcode = 'integrity_constraint_violation';
	end if;
	return NEW;
end; $$ language plpgsql;
create trigger "host_tax_filing_chain_guard" before insert on "host_tax_filing"
	for each row execute function "${FILING_CHAIN_GUARD_FUNCTION}"();`,
} as const satisfies TriggerDef;

export const HOST_TAX_YEAR_FILED_GUARD_TRIGGER = {
	name: 'host_tax_year_filed_guard',
	timing: 'after',
	events: ['insert', 'update'],
	expression: `
create or replace function "${FILED_GUARD_FUNCTION}"() returns trigger as $$
declare
	filed_return "host_tax_year"%rowtype;
begin
	if TG_OP = 'UPDATE' and OLD."filingStatus" in (${FILED_STATUSES}) and NEW."filingStatus" not in (${FILED_STATUSES}) then
		raise exception 'The filed tax return of organization % for % cannot become unfiled.', NEW."organizationId", NEW.year
			using errcode = 'integrity_constraint_violation';
	end if;
	select * into filed_return
	from "host_tax_year" tax_year
	where tax_year."organizationId" = NEW."organizationId" and tax_year.year = NEW.year;
	if not found or filed_return."filingStatus" not in (${FILED_STATUSES}) then
		return null;
	end if;
	if not exists (
		select 1
		from "host_tax_filing" filing
		where filing."organizationId" = filed_return."organizationId"
		  and filing.year = filed_return.year
		  and not exists (select 1 from "host_tax_filing" later where later."correctsFilingId" = filing.id)
		  and filing."informationReturn" = filed_return."informationReturn"
		  and filing."postedMicroUsd" = filed_return."postedMicroUsd"
		  and filing."reducedMicroUsd" = filed_return."reducedMicroUsd"
		  and filing.recipient is not distinct from filed_return.recipient
		  and filing."recipientTinCiphertext" is not distinct from filed_return."recipientTinCiphertext"
		  and filing."recipientTinFingerprint" is not distinct from filed_return."recipientTinFingerprint"
		  and filing."filingReference" is not distinct from filed_return."filingReference"
	) then
		raise exception 'The filed tax return of organization % for % differs from its latest filing record; file a correction.', filed_return."organizationId", filed_return.year
			using errcode = 'integrity_constraint_violation';
	end if;
	return null;
end; $$ language plpgsql;
create constraint trigger "host_tax_year_filed_guard" after insert or update on "host_tax_year"
	deferrable initially deferred for each row execute function "${FILED_GUARD_FUNCTION}"();`,
} as const satisfies TriggerDef;
