/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { countLabel } from '../../common/utils/count-label.util';
import { addDays } from '../../common/utils/time.util';
import { MicroUsd } from '../../common/values/micro-usd.value';
import {
	FIRST_QUOTA_TIER,
	NO_QUOTA_TIER,
	QUOTA_TIER_TRAILING_WINDOW_DAYS,
} from '../constants/organization-quota-tier.constants';
import { OrganizationQuota } from '../entities/organization-quota.entity';
import type {
	QuotaTier,
	QuotaTierLimitKey,
	QuotaTierLimits,
	QuotaTierStanding,
} from '../types/quota-tier.types';

type TierStanding = Omit<QuotaTierStanding, 'organizationId'>;

export function sortedTiers(tiers: readonly QuotaTier[]): QuotaTier[] {
	return [...tiers].sort((left, right) => left.tier - right.tier);
}

function findTier(tiers: readonly QuotaTier[], tier: number): QuotaTier | null {
	return tiers.find((candidate) => candidate.tier === tier) ?? null;
}

function meetsTier(tier: QuotaTier, standing: TierStanding): boolean {
	return (
		(!tier.requiresVerifiedEmail || standing.verifiedEmail) &&
		standing.lifetimeDeposits.atLeast(
			MicroUsd.fromCents(tier.lifetimeDepositCents)
		) &&
		standing.trailingDeposits.atLeast(
			MicroUsd.fromCents(tier.trailingDepositCents)
		)
	);
}

function isTrailingTier(tier: QuotaTier): boolean {
	return tier.trailingDepositCents > 0;
}

function qualifiedTier(
	tiers: readonly QuotaTier[],
	standing: TierStanding
): number {
	return tiers.reduce(
		(highest, tier) =>
			meetsTier(tier, standing) ? Math.max(highest, tier.tier) : highest,
		NO_QUOTA_TIER
	);
}

function retainedTier(tiers: readonly QuotaTier[], heldTier: number): number {
	return tiers.reduce(
		(highest, tier) =>
			tier.tier <= heldTier && !isTrailingTier(tier)
				? Math.max(highest, tier.tier)
				: highest,
		NO_QUOTA_TIER
	);
}

export function earnedTier(
	tiers: readonly QuotaTier[],
	heldTier: number,
	standing: TierStanding
): number {
	return Math.max(
		qualifiedTier(tiers, standing),
		retainedTier(tiers, heldTier)
	);
}

export function nextTier(
	tiers: readonly QuotaTier[],
	currentTier: number
): QuotaTier | null {
	return (
		sortedTiers(tiers).find((candidate) => candidate.tier > currentTier) ?? null
	);
}

export function tierLimits(
	tiers: readonly QuotaTier[],
	tier: number
): QuotaTierLimits | null {
	return findTier(tiers, tier)?.limits ?? null;
}

export function emptyTierLimits(): QuotaTierLimits {
	return {
		totalCpu: 0,
		totalMemory: 0,
		totalDisk: 0,
		totalGpu: 0,
		maxCpuPerWorkload: 0,
		maxMemoryPerWorkload: 0,
		maxDiskPerWorkload: 0,
	};
}

export function quotaTierInconsistency(
	tiers: readonly QuotaTier[]
): string | null {
	const ordered = sortedTiers(tiers);
	for (const [index, tier] of ordered.entries()) {
		if (tier.tier !== FIRST_QUOTA_TIER + index) {
			return `quotaTiers must be numbered from ${FIRST_QUOTA_TIER} without gaps`;
		}
	}
	return null;
}

export function trailingWindowStart(now: Date): Date {
	return addDays(now, -QUOTA_TIER_TRAILING_WINDOW_DAYS);
}

const LIMIT_UNITS = {
	totalCpu: (amount) => `${countLabel(amount, 'vCPU')} in total`,
	totalMemory: (amount) => `${amount} GiB of memory in total`,
	totalDisk: (amount) => `${amount} GiB of disk in total`,
	totalGpu: (amount) => `${countLabel(amount, 'GPU')} in total`,
	maxCpuPerWorkload: (amount) => `${countLabel(amount, 'vCPU')} per workload`,
	maxMemoryPerWorkload: (amount) => `${amount} GiB of memory per workload`,
	maxDiskPerWorkload: (amount) => `${amount} GiB of disk per workload`,
} as const satisfies Record<QuotaTierLimitKey, (amount: number) => string>;

export function describeTierLimit(
	limit: QuotaTierLimitKey,
	amount: number
): string {
	return LIMIT_UNITS[limit](amount);
}

export function tierUnlockRequirement(
	tier: QuotaTier,
	standing: TierStanding
): string {
	if (tier.requiresVerifiedEmail && !standing.verifiedEmail) {
		return "Verify the owner's email address";
	}
	const lifetimeShort = MicroUsd.fromCents(tier.lifetimeDepositCents)
		.subtract(standing.lifetimeDeposits)
		.nonnegative();
	const trailingShort = MicroUsd.fromCents(tier.trailingDepositCents)
		.subtract(standing.trailingDeposits)
		.nonnegative();
	if (trailingShort.isPositive()) {
		return `Deposit ${trailingShort.max(lifetimeShort).toUsd()} USDC more within ${QUOTA_TIER_TRAILING_WINDOW_DAYS} days`;
	}
	return `Deposit ${lifetimeShort.toUsd()} USDC more`;
}

function raised(tierAmount: number, customAmount: number | null): number {
	return Math.max(tierAmount, customAmount ?? 0);
}

export function effectiveQuota(
	organizationId: string,
	tier: QuotaTierLimits,
	custom: OrganizationQuota | null
): OrganizationQuota {
	return new OrganizationQuota({
		organizationId,
		totalCpuQuota: raised(tier.totalCpu, custom?.totalCpuQuota ?? null),
		totalMemoryQuota: raised(
			tier.totalMemory,
			custom?.totalMemoryQuota ?? null
		),
		totalDiskQuota: raised(tier.totalDisk, custom?.totalDiskQuota ?? null),
		totalGpuQuota: raised(tier.totalGpu, custom?.totalGpuQuota ?? null),
		allowedGpuTypes: custom?.allowedGpuTypes ?? null,
		maxCpuPerWorkload: raised(
			tier.maxCpuPerWorkload,
			custom?.maxCpuPerWorkload ?? null
		),
		maxMemoryPerWorkload: raised(
			tier.maxMemoryPerWorkload,
			custom?.maxMemoryPerWorkload ?? null
		),
		maxDiskPerWorkload: raised(
			tier.maxDiskPerWorkload,
			custom?.maxDiskPerWorkload ?? null
		),
		maxDiskPerNonEphemeralWorkload:
			custom?.maxDiskPerNonEphemeralWorkload ?? null,
		maxCpuPerGpuWorkload: custom?.maxCpuPerGpuWorkload ?? null,
		maxMemoryPerGpuWorkload: custom?.maxMemoryPerGpuWorkload ?? null,
		maxDiskPerGpuWorkload: custom?.maxDiskPerGpuWorkload ?? null,
	});
}
