/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TAX_RATE_BASIS_POINTS_SCALE } from '@snapflow/schemas/billing/constants/consumption-tax.constants';
import { minBigInt } from '../../../common/utils/fixed-point.util';
import type { ConsumptionTaxDto } from '../../dto/billing-profile.dto';
import type {
	ChargeTaxComposition,
	ConsumptionTaxAmount,
	TaxedRefundLine,
} from '../../types/consumption-tax.types';

interface RefundTaxInput {
	amountMicroUsd: bigint;
	lines: readonly TaxedRefundLine[];
	compositions: readonly ChargeTaxComposition[];
	customerTax: ConsumptionTaxDto | null;
}

const HALF = 2n;
const KEY_SEPARATOR = ':';

export function taxInGrossMicroUsd(
	grossMicroUsd: bigint,
	rateBasisPoints: number
): bigint {
	const rate = BigInt(rateBasisPoints);
	const divisor = BigInt(TAX_RATE_BASIS_POINTS_SCALE) + rate;
	return (grossMicroUsd * rate + divisor / HALF) / divisor;
}

function taxedShares(
	amountMicroUsd: bigint,
	composition: readonly ChargeTaxComposition[]
): { tax: ConsumptionTaxDto | null; grossMicroUsd: bigint }[] {
	const groups = [...composition].sort(
		(left, right) =>
			Number(right.grossMicroUsd > left.grossMicroUsd) -
			Number(left.grossMicroUsd > right.grossMicroUsd)
	);
	const total = groups.reduce((sum, group) => sum + group.grossMicroUsd, 0n);
	const shares = groups.map((group) => ({
		tax:
			group.country === null || group.rateBasisPoints === null
				? null
				: { country: group.country, rateBasisPoints: group.rateBasisPoints },
		grossMicroUsd: (amountMicroUsd * group.grossMicroUsd) / total,
	}));
	const [largest] = shares;
	if (largest) {
		largest.grossMicroUsd +=
			amountMicroUsd -
			shares.reduce((sum, share) => sum + share.grossMicroUsd, 0n);
	}
	return shares;
}

export function refundConsumptionTaxes(
	input: RefundTaxInput
): ConsumptionTaxAmount[] {
	const gross = new Map<string, { tax: ConsumptionTaxDto; gross: bigint }>();
	const add = (tax: ConsumptionTaxDto | null, grossMicroUsd: bigint) => {
		if (tax === null || grossMicroUsd <= 0n) return;
		const key = [tax.country, tax.rateBasisPoints].join(KEY_SEPARATOR);
		gross.set(key, {
			tax,
			gross: (gross.get(key)?.gross ?? 0n) + grossMicroUsd,
		});
	};
	let unallocated = input.amountMicroUsd;
	for (const line of input.lines) {
		const amount = minBigInt(line.amountMicroUsd, unallocated);
		unallocated -= amount;
		const composition = input.compositions.filter(
			({ chargeId }) => chargeId === line.chargeId
		);
		if (composition.length === 0) {
			add(input.customerTax, amount);
			continue;
		}
		for (const share of taxedShares(amount, composition)) {
			add(share.tax, share.grossMicroUsd);
		}
	}
	add(input.customerTax, unallocated);
	return [...gross.values()]
		.flatMap(({ tax, gross: grossMicroUsd }) => {
			const taxMicroUsd = taxInGrossMicroUsd(
				grossMicroUsd,
				tax.rateBasisPoints
			);
			return taxMicroUsd === 0n
				? []
				: [
						{
							country: tax.country,
							rateBasisPoints: tax.rateBasisPoints,
							netMicroUsd: (grossMicroUsd - taxMicroUsd).toString(),
							taxMicroUsd: taxMicroUsd.toString(),
						},
					];
		})
		.sort(
			(left, right) =>
				left.country.localeCompare(right.country) ||
				left.rateBasisPoints - right.rateBasisPoints
		);
}

export function refundTaxMicroUsd(
	taxes: readonly Pick<ConsumptionTaxAmount, 'taxMicroUsd'>[]
): bigint {
	return taxes.reduce((sum, { taxMicroUsd }) => sum + BigInt(taxMicroUsd), 0n);
}
