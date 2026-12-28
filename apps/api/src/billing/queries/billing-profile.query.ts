/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type ObjectQuery, QueryOrder, raw } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { CustomerType } from '@snapflow/schemas/billing/constants/customer-type.constants';
import {
	UK_COUNTRY_CODE,
	VAT_ID_CHECKED_COUNTRIES,
	VAT_ID_RECHECK_DAYS,
	VAT_ID_RECHECK_RETRY_HOURS,
} from '../constants/billing-profile.constants';
import { BillingProfile } from '../entities/billing-profile.entity';
import { BillingTaxEvidence } from '../entities/billing-tax-evidence.entity';
import { consumptionTaxOf } from '../utils/billing-profile/consumption-tax.util';

function confirmationDue(now: Date): ObjectQuery<BillingProfile> {
	return {
		[raw(
			(alias: string) => `(
	${alias}."vatIdConfirmedAt" + make_interval(days => ?) <= ?
	AND ${alias}."vatIdCheckedAt" + LEAST(
		make_interval(hours => ?),
		GREATEST(
			make_interval(hours => ?),
			${alias}."vatIdCheckedAt" - (${alias}."vatIdConfirmedAt" + make_interval(days => ?))
		)
	) <= ?
)`,
			[
				VAT_ID_RECHECK_DAYS,
				now,
				VAT_ID_RECHECK_RETRY_HOURS.LONGEST,
				VAT_ID_RECHECK_RETRY_HOURS.FIRST,
				VAT_ID_RECHECK_DAYS,
				now,
			]
		)]: true,
	};
}

function organizationNotDeleted(): ObjectQuery<BillingProfile> {
	return {
		[raw(
			(alias: string) => `EXISTS (
	SELECT 1 FROM organization
	WHERE organization.id = ${alias}."organizationId"
	  AND organization."deletedAt" IS NULL
)`
		)]: true,
	};
}

export function dueVatIdProfiles(
	manager: EntityManager,
	now: Date,
	limit: number,
	ukRegisterAvailable: boolean
): Promise<BillingProfile[]> {
	const countries = [...VAT_ID_CHECKED_COUNTRIES].filter(
		(country) => ukRegisterAvailable || country !== UK_COUNTRY_CODE
	);
	return manager.find(
		BillingProfile,
		{
			customerType: CustomerType.BUSINESS,
			country: { $in: countries },
			taxIdCiphertext: { $ne: null },
			vatIdRejectedAt: null,
			$and: [
				organizationNotDeleted(),
				{ $or: [{ vatIdValidatedAt: null }, confirmationDue(now)] },
			],
		},
		{
			orderBy: {
				vatIdCheckedAt: QueryOrder.ASC_NULLS_FIRST,
				organizationId: QueryOrder.ASC,
			},
			limit,
		}
	);
}

export async function consumptionTaxRate(
	manager: EntityManager,
	organizationId: string,
	at: Date
): Promise<number | null> {
	const profile = await manager.findOne(BillingProfile, { organizationId });
	return consumptionTaxOf(profile, at)?.rateBasisPoints ?? null;
}

export type BillingCountryDeclaration = Pick<
	BillingProfile,
	| 'organizationId'
	| 'country'
	| 'ipCountryAtDeclaration'
	| 'ipRegionAtDeclaration'
	| 'declaredAt'
>;

export async function billingCountryDeclarations(
	manager: EntityManager,
	organizationIds: readonly string[]
): Promise<Map<string, BillingCountryDeclaration>> {
	if (organizationIds.length === 0) return new Map();
	const profiles = await manager.find(
		BillingProfile,
		{ organizationId: { $in: [...organizationIds] } },
		{
			fields: [
				'organizationId',
				'country',
				'ipCountryAtDeclaration',
				'ipRegionAtDeclaration',
				'declaredAt',
			],
			disableIdentityMap: true,
		}
	);
	return new Map(profiles.map((profile) => [profile.organizationId, profile]));
}

export function taxEvidenceHistory(
	manager: EntityManager,
	organizationId: string,
	limit: number
): Promise<BillingTaxEvidence[]> {
	return manager.find(
		BillingTaxEvidence,
		{ organizationId },
		{ orderBy: { recordedAt: QueryOrder.DESC }, limit }
	);
}

export function confirmedVatIdEvidenceBefore(
	manager: EntityManager,
	organizationId: string,
	before: Date
): Promise<BillingTaxEvidence | null> {
	return manager.findOne(
		BillingTaxEvidence,
		{
			organizationId,
			customerType: CustomerType.BUSINESS,
			taxIdCiphertext: { $ne: null },
			vatIdValidatedAt: { $ne: null },
			recordedAt: { $lt: before },
		},
		{ orderBy: { recordedAt: QueryOrder.DESC } }
	);
}
