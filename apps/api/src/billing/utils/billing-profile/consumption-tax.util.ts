/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TAX_RATE_BASIS_POINTS_SCALE } from '@snapflow/schemas/billing/constants/consumption-tax.constants';
import {
	CustomerType,
	hasConsumerProtection,
} from '@snapflow/schemas/billing/constants/customer-type.constants';
import { consumptionTaxRateBasisPoints } from '@snapflow/schemas/billing/utils/consumption-tax-rate.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { VAT_ID_CHECKED_COUNTRIES } from '../../constants/billing-profile.constants';
import type { ConsumptionTaxDto } from '../../dto/billing-profile.dto';
import type { BillingProfile } from '../../entities/billing-profile.entity';
import { VatIdStatus } from '../../enums/vat-id-status.enum';
import { evidencedCountries } from './country-evidence.util';

export type TaxProfile = Pick<
	BillingProfile,
	| 'customerType'
	| 'country'
	| 'taxIdCiphertext'
	| 'vatIdValidatedAt'
	| 'vatIdRejectedAt'
	| 'ipCountryAtDeclaration'
>;

const HALF = 2n;

export function needsVatIdCheck(
	profile: Pick<TaxProfile, 'customerType' | 'country' | 'taxIdCiphertext'>
): boolean {
	return (
		profile.customerType === CustomerType.BUSINESS &&
		VAT_ID_CHECKED_COUNTRIES.has(profile.country) &&
		profile.taxIdCiphertext !== null
	);
}

export function vatIdStatus(profile: TaxProfile): VatIdStatus {
	if (!needsVatIdCheck(profile)) return VatIdStatus.NOT_APPLICABLE;
	if (profile.vatIdValidatedAt) return VatIdStatus.VALID;
	return profile.vatIdRejectedAt ? VatIdStatus.REJECTED : VatIdStatus.PENDING;
}

export function isReverseCharged(profile: TaxProfile): boolean {
	return vatIdStatus(profile) === VatIdStatus.VALID;
}

export function isConsumerProtected(
	profile: Pick<TaxProfile, 'customerType' | 'country'>
): boolean {
	return hasConsumerProtection(profile.customerType, profile.country);
}

export function consumptionTaxOf(
	profile: TaxProfile | null,
	at: Date
): ConsumptionTaxDto | null {
	if (!profile || isReverseCharged(profile)) return null;
	for (const country of evidencedCountries(profile)) {
		const rateBasisPoints = consumptionTaxRateBasisPoints(country, at);
		if (rateBasisPoints !== null) return { country, rateBasisPoints };
	}
	return null;
}

export function taxMicroUsd(
	amountMicroUsd: bigint,
	rateBasisPoints: number
): bigint {
	const scale = BigInt(TAX_RATE_BASIS_POINTS_SCALE);
	return (amountMicroUsd * BigInt(rateBasisPoints) + scale / HALF) / scale;
}

export function withConsumptionTax(
	amount: MicroUsd,
	rateBasisPoints: number | null
): MicroUsd {
	return rateBasisPoints === null
		? amount
		: amount.add(MicroUsd.of(taxMicroUsd(amount.toBigInt(), rateBasisPoints)));
}
