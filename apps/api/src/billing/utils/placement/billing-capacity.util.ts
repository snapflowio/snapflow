/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MicroUsd } from '../../../common/values/micro-usd.value';
import { FUNDING_POLICY } from '../../constants/funding.constants';
import { MACHINE_EXPOSURE_CEILING_CENTS } from '../../constants/machine-trust.constants';
import { BillingRestriction } from '../../enums/billing-restriction.enum';
import { MachineTrustStage } from '../../enums/machine-trust-stage.enum';
import { BillingRestrictedException } from '../../exceptions/billing-restricted.exception';
import type { FundingChange } from '../funding/funding-change.util';
import {
	type FundingState,
	funded,
	requiredFunding,
} from '../funding/funding-state.util';
import { coverageMicroUsd } from '../funding/runway.util';

export interface CustomerStanding {
	state: FundingState;
	monthSpendMicroUsd: MicroUsd;
	monthlyLimitMicroUsd: MicroUsd | null;
}

export function customerRestriction(
	{ state, monthSpendMicroUsd, monthlyLimitMicroUsd }: CustomerStanding,
	change: FundingChange
): BillingRestrictedException | null {
	if (change.hourlyMicroUsd.isZero()) return null;
	const refused = (restriction: BillingRestriction) =>
		new BillingRestrictedException(restriction, {
			requiredMicroUsd: requiredFunding(state, change),
			availableMicroUsd: state.escrow.spendableMicroUsd,
		});
	if (!funded(state, change)) {
		return refused(BillingRestriction.INSUFFICIENT_CREDIT);
	}
	if (
		monthlyLimitMicroUsd !== null &&
		monthSpendMicroUsd.atLeast(monthlyLimitMicroUsd)
	) {
		return refused(BillingRestriction.MONTHLY_BUDGET_EXHAUSTED);
	}
	return null;
}

export function machineExposureCeilingCents(trustStage: string): number {
	return trustStage === MachineTrustStage.ESTABLISHED
		? MACHINE_EXPOSURE_CEILING_CENTS.ESTABLISHED
		: MACHINE_EXPOSURE_CEILING_CENTS.PROBATIONARY;
}

export function withinCeiling(
	exposure: MicroUsd,
	ceiling: MicroUsd,
	hourlyMicroUsd: MicroUsd
): boolean {
	return (
		hourlyMicroUsd.isZero() ||
		exposure
			.add(
				coverageMicroUsd(hourlyMicroUsd, FUNDING_POLICY.startCoverageSeconds)
			)
			.atMost(ceiling)
	);
}
