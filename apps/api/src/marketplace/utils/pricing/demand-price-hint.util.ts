/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BASIS_POINTS_DENOMINATOR,
	BASIS_POINTS_SCALE,
} from '../../../common/constants/money.constants';
import { DEMAND_PRICE_HINT } from '../../constants/pricing.constants';

export function demandAdjustmentBasisPoints(
	fillBasisPoints: number,
	unmetOrganizations: number
): number {
	if (
		fillBasisPoints >= DEMAND_PRICE_HINT.HIGH_FILL_BASIS_POINTS ||
		unmetOrganizations >= DEMAND_PRICE_HINT.MINIMUM_UNMET_ORGANIZATIONS
	) {
		return DEMAND_PRICE_HINT.STEP_BASIS_POINTS;
	}
	if (fillBasisPoints <= DEMAND_PRICE_HINT.LOW_FILL_BASIS_POINTS) {
		return -DEMAND_PRICE_HINT.STEP_BASIS_POINTS;
	}
	return 0;
}

export function demandAdjustedMicroUsd(
	microUsd: string,
	adjustmentBasisPoints: number
): string {
	return (
		(BigInt(microUsd) * BigInt(BASIS_POINTS_SCALE + adjustmentBasisPoints)) /
		BASIS_POINTS_DENOMINATOR
	).toString();
}
