/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MicroUsd } from '../../../common/values/micro-usd.value';
import { BillingAdjustmentKind } from '../../constants/billing.constants';
import type { BillingLineAdjustment } from '../../entities/billing-line-adjustment.entity';
import type { BillingLineItem } from '../../entities/billing-line-item.entity';

type AdjustedAmount = 'amountMicroUsd' | 'supplyCostMicroUsd';

function signedSum(
	adjustments: readonly Pick<BillingLineAdjustment, AdjustedAmount | 'kind'>[],
	amount: AdjustedAmount
): MicroUsd {
	return MicroUsd.sum(
		adjustments.map((entry) => {
			const value = MicroUsd.parse(entry[amount]);
			return entry.kind === BillingAdjustmentKind.DEBIT
				? value
				: value.negate();
		})
	);
}

export function billingLineAmounts(
	line: Pick<BillingLineItem, AdjustedAmount>,
	adjustments: readonly Pick<BillingLineAdjustment, AdjustedAmount | 'kind'>[]
): {
	adjustmentMicroUsd: string;
	effectiveMicroUsd: string;
	effectiveSupplyCostMicroUsd: string;
} {
	const adjustment = signedSum(adjustments, 'amountMicroUsd');
	const effective = MicroUsd.parse(line.amountMicroUsd).add(adjustment);
	const effectiveSupply = MicroUsd.parse(line.supplyCostMicroUsd).add(
		signedSum(adjustments, 'supplyCostMicroUsd')
	);
	if (effective.isNegative() || effectiveSupply.isNegative()) {
		throw new Error('Billing line adjustments exceed the original charge');
	}
	return {
		adjustmentMicroUsd: adjustment.toString(),
		effectiveMicroUsd: effective.toString(),
		effectiveSupplyCostMicroUsd: effectiveSupply.toString(),
	};
}
