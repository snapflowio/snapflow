/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	OrganizationQuotaTier,
	QuotaTier,
	QuotaTierLimits,
} from '@snapflow/api-client';
import type { KeysOfType } from '#lib/utils/type-utils.ts';
import { centsToMicroUsd, formatUsd } from '#lib/utils/usd.ts';

export const NO_QUOTA_TIER = 0;

type TierLimitKey = KeysOfType<QuotaTierLimits, number>;

interface TierLimitColumn {
	label: string;
	unit: string;
	total: TierLimitKey;
	perWorkload?: TierLimitKey;
}

export interface TierLimitCell {
	label: string;
	total: string;
	perWorkload: string | null;
}

const TIER_LIMIT_COLUMNS: readonly TierLimitColumn[] = [
	{
		label: 'vCPUs',
		unit: '',
		total: 'totalCpu',
		perWorkload: 'maxCpuPerWorkload',
	},
	{
		label: 'Memory',
		unit: ' GiB',
		total: 'totalMemory',
		perWorkload: 'maxMemoryPerWorkload',
	},
	{
		label: 'Disk',
		unit: ' GiB',
		total: 'totalDisk',
		perWorkload: 'maxDiskPerWorkload',
	},
	{ label: 'GPUs', unit: '', total: 'totalGpu' },
];

export function tierLimitCells(limits: QuotaTierLimits): TierLimitCell[] {
	return TIER_LIMIT_COLUMNS.map((column) => ({
		label: column.label,
		total: `${limits[column.total]}${column.unit}`,
		perWorkload: column.perWorkload
			? `${limits[column.perWorkload]}${column.unit} / workload`
			: null,
	}));
}

export interface TierProgress {
	tier: QuotaTier;
	depositedMicroUsd: string;
	requiredMicroUsd: string;
	trailing: boolean;
	emailMissing: boolean;
}

export function tierLabel(tier: number): string {
	return tier === NO_QUOTA_TIER ? 'No tier' : `Tier ${tier}`;
}

export function tierRequirements(
	tier: QuotaTier,
	trailingWindowDays: number
): string[] {
	const requirements: string[] = [];
	if (tier.requiresVerifiedEmail) requirements.push('Verified email');
	if (tier.lifetimeDepositCents > 0) {
		requirements.push(
			`${formatUsd(centsToMicroUsd(tier.lifetimeDepositCents))} deposited in total`
		);
	}
	if (tier.trailingDepositCents > 0) {
		requirements.push(
			`${formatUsd(centsToMicroUsd(tier.trailingDepositCents))} deposited every ${trailingWindowDays} days`
		);
	}
	return requirements;
}

export function nextTierProgress(
	standing: OrganizationQuotaTier
): TierProgress | null {
	const tier = standing.tiers.find(
		(candidate) => candidate.tier === standing.nextTier
	);
	if (!tier) return null;
	const trailing = tier.trailingDepositCents > 0;
	return {
		tier,
		trailing,
		emailMissing: tier.requiresVerifiedEmail && !standing.verifiedEmail,
		depositedMicroUsd: trailing
			? standing.trailingDepositMicroUsd
			: standing.lifetimeDepositMicroUsd,
		requiredMicroUsd: centsToMicroUsd(
			trailing ? tier.trailingDepositCents : tier.lifetimeDepositCents
		),
	};
}
