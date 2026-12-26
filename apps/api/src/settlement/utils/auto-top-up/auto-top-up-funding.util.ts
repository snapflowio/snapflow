/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { MINIMUM_FUNDING_CHANGE } from '../../../billing/utils/funding/funding-change.util';
import {
	type FundingState,
	requiredFunding,
} from '../../../billing/utils/funding/funding-state.util';
import { coverageMicroUsd } from '../../../billing/utils/funding/runway.util';
import { MICRO_USD_PER_USD } from '../../../common/constants/money.constants';
import { millisecondsBetween } from '../../../common/utils/time.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import {
	AUTO_TOP_UP_DEFAULT_MAX_RELAY_FEE_MICRO_USD,
	AUTO_TOP_UP_DEFAULT_TIMES_PER_DAY,
	AUTO_TOP_UP_LEAD_SECONDS,
} from '../../constants/auto-top-up.constants';
import { AutoTopUpCoverage } from '../../enums/auto-top-up/auto-top-up-coverage.enum';
import {
	type AutoTopUpLimits,
	type AutoTopUpTerms,
	autoTopUpMinInterval,
	nextTopUpAt,
} from './auto-top-up.util';

export interface TopUpLevels {
	required: MicroUsd;
	recommended: MicroUsd;
}

function wholeUsd(amount: MicroUsd): MicroUsd {
	return amount.divideCeil(MICRO_USD_PER_USD).multiply(MICRO_USD_PER_USD);
}

function costsNothing(state: FundingState): boolean {
	return [
		state.burnMicroUsdPerHour,
		state.keptDiskMicroUsdPerHour,
		state.owedMicroUsd,
		state.resumeMicroUsd,
	].every((cost) => cost.isZero());
}

export function topUpLevels(
	state: FundingState,
	minimumDeposit: MicroUsd
): TopUpLevels {
	const base = requiredFunding(state, MINIMUM_FUNDING_CHANGE);
	const withLead = (leadSeconds: number) =>
		base.add(coverageMicroUsd(state.burnMicroUsdPerHour, leadSeconds));
	return {
		required: costsNothing(state)
			? MicroUsd.ZERO
			: withLead(AUTO_TOP_UP_LEAD_SECONDS.REQUIRED),
		recommended: minimumDeposit.max(
			wholeUsd(withLead(AUTO_TOP_UP_LEAD_SECONDS.RECOMMENDED))
		),
	};
}

function chosenLevel(setting: string | null, levels: TopUpLevels): MicroUsd {
	return MicroUsd.parseNullable(setting) ?? levels.recommended;
}

export function topUpBelow(
	setting: string | null,
	levels: TopUpLevels
): MicroUsd {
	return levels.required.max(chosenLevel(setting, levels));
}

export function defaultTopUpTerms(
	state: FundingState,
	minimumDeposit: MicroUsd
): AutoTopUpTerms {
	const minIntervalSeconds = autoTopUpMinInterval(
		AUTO_TOP_UP_DEFAULT_TIMES_PER_DAY
	);
	const maxRelayFee = MicroUsd.of(AUTO_TOP_UP_DEFAULT_MAX_RELAY_FEE_MICRO_USD);
	const burned = coverageMicroUsd(
		state.burnMicroUsdPerHour,
		minIntervalSeconds
	);
	return {
		amountMicroUsd: minimumDeposit
			.max(wholeUsd(burned.add(maxRelayFee)))
			.toString(),
		maxRelayFeeMicroUsd: maxRelayFee.toString(),
		minIntervalSeconds,
	};
}

export function topUpDue(
	limits: AutoTopUpLimits,
	setting: string | null,
	{ chainNow, escrow }: FundingState,
	levels: TopUpLevels
): boolean {
	const next = nextTopUpAt(limits);
	if (next !== null && chainNow < next) return false;
	return (
		escrow.spendableMicroUsd.lessThan(levels.required) ||
		escrow.spendableMicroUsd
			.add(escrow.pendingWithdrawalMicroUsd)
			.lessThan(chosenLevel(setting, levels))
	);
}

export function topUpCoverage(
	limits: AutoTopUpLimits,
	state: FundingState
): AutoTopUpCoverage {
	const { burnMicroUsdPerHour, chainNow, escrow, stopLevelMicroUsd } = state;
	if (!burnMicroUsdPerHour.isPositive()) return AutoTopUpCoverage.COVERED;
	const deposited = MicroUsd.parse(limits.amountMicroUsd).subtract(
		MicroUsd.parse(limits.maxRelayFeeMicroUsd)
	);
	const next = nextTopUpAt(limits);
	const burnedBeforeNext =
		next === null || next <= chainNow
			? MicroUsd.ZERO
			: coverageMicroUsd(
					burnMicroUsdPerHour,
					Math.ceil(
						millisecondsBetween(chainNow, next) / MILLISECONDS_PER_SECOND
					)
				);
	const keepsUp =
		deposited.atLeast(
			coverageMicroUsd(burnMicroUsdPerHour, limits.minIntervalSeconds)
		) &&
		escrow.spendableMicroUsd
			.subtract(burnedBeforeNext)
			.atLeast(stopLevelMicroUsd);
	return keepsUp ? AutoTopUpCoverage.COVERED : AutoTopUpCoverage.RATE_TOO_LOW;
}
