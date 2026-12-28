/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { maxBigInt } from '../../../common/utils/fixed-point.util';
import { VoucherLimit } from '../../enums/vouchers/voucher-limit.enum';

export interface SignerBound {
	bound: bigint;
	limit: VoucherLimit;
}

interface VoucherBounds {
	charged: bigint;
	previous: bigint;
	balanceBound: bigint;
	budgetBound: bigint | null;
	signerBound: SignerBound | null;
}

interface SignableVoucher {
	cumulative: bigint;
	limitedBy: VoucherLimit | null;
}

export function signableCumulative(bounds: VoucherBounds): SignableVoucher {
	const limits: [VoucherLimit, bigint][] = [];
	if (bounds.budgetBound !== null) {
		limits.push([VoucherLimit.MONTHLY_BUDGET, bounds.budgetBound]);
	}
	limits.push([VoucherLimit.CUSTOMER_BALANCE, bounds.balanceBound]);
	if (bounds.signerBound !== null) {
		limits.push([bounds.signerBound.limit, bounds.signerBound.bound]);
	}
	let cumulative = bounds.charged;
	let limitedBy: VoucherLimit | null = null;
	for (const [limit, bound] of limits) {
		if (bound < cumulative) {
			cumulative = bound;
			limitedBy = limit;
		}
	}
	return { cumulative: maxBigInt(cumulative, bounds.previous), limitedBy };
}

export function channelBound(
	remaining: bigint,
	otherChannelsOutstanding: bigint,
	closed: bigint
): bigint {
	return closed + maxBigInt(0n, remaining - otherChannelsOutstanding);
}
