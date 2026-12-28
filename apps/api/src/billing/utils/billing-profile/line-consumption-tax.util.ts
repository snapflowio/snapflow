/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import type { BillingLineItem } from '../../entities/billing-line-item.entity';
import { BillingProfile } from '../../entities/billing-profile.entity';
import {
	consumptionTaxOf,
	type TaxProfile,
	taxMicroUsd,
} from './consumption-tax.util';

export type ChargeConsumptionTax = Pick<
	BillingLineItem,
	'taxCountry' | 'taxRateBasisPoints' | 'customerType' | 'customerCountry'
>;

export const UNCHARGED: ChargeConsumptionTax = {
	taxCountry: null,
	taxRateBasisPoints: null,
	customerType: null,
	customerCountry: null,
};

export function chargeConsumptionTax(
	profile: TaxProfile | null,
	at: Date
): ChargeConsumptionTax {
	const tax = consumptionTaxOf(profile, at);
	return {
		taxCountry: tax?.country ?? null,
		taxRateBasisPoints: tax?.rateBasisPoints ?? null,
		customerType: profile?.customerType ?? null,
		customerCountry: profile?.country ?? null,
	};
}

export async function lineConsumptionTax(
	manager: EntityManager,
	organizationId: string,
	at: Date
): Promise<ChargeConsumptionTax> {
	return chargeConsumptionTax(
		await manager.findOne(BillingProfile, { organizationId }),
		at
	);
}

export function chargedConsumptionTax(
	charged: MicroUsd,
	{ taxRateBasisPoints }: Pick<ChargeConsumptionTax, 'taxRateBasisPoints'>
): MicroUsd {
	return taxRateBasisPoints === null
		? MicroUsd.ZERO
		: MicroUsd.of(taxMicroUsd(charged.toBigInt(), taxRateBasisPoints));
}
