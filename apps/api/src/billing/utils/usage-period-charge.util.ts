/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { millisecondsBetween } from '../../common/utils/time.util';
import type {
	LinePrice,
	PriceTerms,
} from '../../marketplace/types/pricing.types';
import { priceUsage } from '../../marketplace/utils/pricing/pricing.util';
import type { WorkloadUsagePeriod } from '../../usage/entities/workload-usage-period.entity';
import {
	intendedQuantities,
	periodAllocation,
} from '../../usage/utils/usage-quantities.util';

type AccruingUsagePeriod = Pick<
	WorkloadUsagePeriod,
	'mode' | 'startAt' | 'cpu' | 'mem' | 'disk' | 'gpu'
>;

export function usagePeriodCharge(
	terms: PriceTerms,
	period: AccruingUsagePeriod,
	observedAt: Date
): LinePrice {
	const elapsed = BigInt(
		Math.max(0, millisecondsBetween(period.startAt, observedAt))
	);
	return priceUsage(
		terms,
		intendedQuantities(periodAllocation(period), period.mode, elapsed)
	);
}
