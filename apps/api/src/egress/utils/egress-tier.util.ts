/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BYTES_PER_GIB } from '@snapflow/schemas/common/constants/byte.constants';
import { MICRO_USD_PER_USD } from '../../common/constants/money.constants';
import { addDays } from '../../common/utils/time.util';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { NETWORK_METER_POLICY } from '../../machine/constants/machine-network-meter.constants';
import { EgressTier } from '../enums/egress-tier.enum';
import type {
	EgressPolicy,
	EgressStanding,
	EgressTierLimits,
	EgressTierState,
} from '../types/egress-tier.types';

const BITS_PER_MEGABIT = Number(NETWORK_METER_POLICY.bitsPerMegabit);
const FIRST_DAY_OF_MONTH = 1;

function gibibytes(gib: number): bigint {
	return BigInt(gib) * BigInt(BYTES_PER_GIB);
}

export function egressMonthStart(now: Date): Date {
	return new Date(
		Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), FIRST_DAY_OF_MONTH)
	);
}

export function egressMinimumCharged(policy: EgressPolicy): MicroUsd {
	return MicroUsd.of(BigInt(policy.newMinimumChargedUsd) * MICRO_USD_PER_USD);
}

function trustedEligibleAt(
	standing: EgressStanding,
	policy: EgressPolicy
): Date {
	return addDays(standing.createdAt, policy.newMinimumAgeDays);
}

export function automaticEgressTier(
	standing: EgressStanding,
	policy: EgressPolicy,
	now: Date
): EgressTier {
	const oldEnough =
		now.getTime() >= trustedEligibleAt(standing, policy).getTime();
	const charged = standing.chargedMicroUsd.atLeast(
		egressMinimumCharged(policy)
	);
	return oldEnough && charged && !standing.openAbuseCase
		? EgressTier.TRUSTED
		: EgressTier.NEW;
}

export function egressTierLimits(
	tier: EgressTier,
	policy: EgressPolicy
): EgressTierLimits {
	switch (tier) {
		case EgressTier.NEW:
			return {
				tier,
				bandwidthMbps: policy.new.mbps,
				monthlyGib: policy.new.monthlyGib,
			};
		case EgressTier.TRUSTED:
			return {
				tier,
				bandwidthMbps: policy.trusted.mbps,
				monthlyGib: policy.trusted.monthlyGib,
			};
		case EgressTier.VERIFIED:
			return { tier, bandwidthMbps: null, monthlyGib: null };
	}
}

export function egressTierLadder(policy: EgressPolicy): EgressTierLimits[] {
	return Object.values(EgressTier).map((tier) =>
		egressTierLimits(tier, policy)
	);
}

export function resolveEgressTier(
	standing: EgressStanding,
	policy: EgressPolicy,
	now: Date
): EgressTierState {
	const automaticTier = automaticEgressTier(standing, policy, now);
	const tier = standing.override ?? automaticTier;
	const limits = egressTierLimits(tier, policy);
	const overQuota =
		limits.monthlyGib !== null &&
		standing.monthEgressBytes >= gibibytes(limits.monthlyGib);
	const bandwidthMbps = overQuota ? policy.overQuotaMbps : limits.bandwidthMbps;
	return {
		standing,
		tier,
		automaticTier,
		limits,
		overQuota,
		bandwidthMbps,
		bandwidthBps:
			bandwidthMbps === null ? null : bandwidthMbps * BITS_PER_MEGABIT,
		monthStartedAt: egressMonthStart(now),
		trustedEligibleAt: trustedEligibleAt(standing, policy),
	};
}
