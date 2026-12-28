/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TAX_ID_MASK } from '../../constants/billing-profile.constants';
import type {
	BillingProfileDto,
	BillingReceiptBillToDto,
	BillingTaxEvidenceDto,
} from '../../dto/billing-profile.dto';
import type { BillingProfile } from '../../entities/billing-profile.entity';
import type { BillingTaxEvidence } from '../../entities/billing-tax-evidence.entity';
import {
	consumptionTaxOf,
	isConsumerProtected,
	isReverseCharged,
	vatIdStatus,
} from './consumption-tax.util';

export function maskTaxId(taxId: string): string {
	const visible = taxId.slice(-TAX_ID_MASK.VISIBLE_CHARACTERS);
	return `${TAX_ID_MASK.CHARACTER.repeat(taxId.length - visible.length)}${visible}`;
}

export function toBillingReceiptBillToDto(
	profile: BillingProfile,
	taxId: string | null,
	reverseCharge: boolean
): BillingReceiptBillToDto {
	return {
		customerType: profile.customerType,
		legalName: profile.legalName,
		addressLine1: profile.addressLine1,
		addressLine2: profile.addressLine2,
		city: profile.city,
		region: profile.region,
		postalCode: profile.postalCode,
		country: profile.country,
		taxId,
		reverseCharge,
	};
}

export function toBillingProfileDto(
	profile: BillingProfile,
	taxId: string | null,
	now: Date
): BillingProfileDto {
	const { reverseCharge, ...details } = toBillingReceiptBillToDto(
		profile,
		taxId,
		isReverseCharged(profile)
	);
	return {
		...details,
		vatIdStatus: vatIdStatus(profile),
		vatIdValidatedAt: profile.vatIdValidatedAt?.toISOString() ?? null,
		consumerProtection: isConsumerProtected(profile),
		consumptionTax: reverseCharge ? null : consumptionTaxOf(profile, now),
		declaredAt: profile.declaredAt.toISOString(),
		updatedAt: profile.updatedAt.toISOString(),
	};
}

export function toBillingTaxEvidenceDto(
	evidence: BillingTaxEvidence,
	taxId: string | null
): BillingTaxEvidenceDto {
	return {
		id: evidence.id,
		recordedAt: evidence.recordedAt.toISOString(),
		customerType: evidence.customerType,
		country: evidence.country,
		ipCountry: evidence.ipCountryAtDeclaration,
		declaredAt: evidence.declaredAt.toISOString(),
		taxId,
		vatIdStatus: vatIdStatus(evidence),
		vatIdValidationName: evidence.vatIdValidationName,
		vatIdConfirmedAt: evidence.vatIdConfirmedAt?.toISOString() ?? null,
	};
}
