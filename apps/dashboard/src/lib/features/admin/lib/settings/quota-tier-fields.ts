/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { QuotaTier, QuotaTierClassLimits } from '@snapflow/api-client';
import type { KeysOfType } from '#lib/utils/type-utils.ts';
import { centsToMicroUsd, formatUsd } from '#lib/utils/usd.ts';

export type QuotaTierLimitKey = KeysOfType<QuotaTierClassLimits, number>;
export type QuotaTierDepositKey = Exclude<
	KeysOfType<QuotaTier, number>,
	'tier'
>;

interface QuotaTierInput<TName extends string> {
	name: TName;
	label: string;
	unit: string;
}

export const QUOTA_TIER_DEPOSIT_FIELDS = [
	{
		name: 'lifetimeDepositCents',
		label: 'Deposited in total',
		unit: 'cents',
	},
	{
		name: 'trailingDepositCents',
		label: 'Deposited in the trailing window',
		unit: 'cents',
	},
] as const satisfies readonly QuotaTierInput<QuotaTierDepositKey>[];

export const QUOTA_TIER_LIMIT_FIELDS = [
	{ name: 'totalCpu', label: 'Total CPU', unit: 'vCPUs' },
	{ name: 'totalMemory', label: 'Total memory', unit: 'GiB' },
	{ name: 'totalDisk', label: 'Total disk', unit: 'GiB' },
	{ name: 'totalGpu', label: 'Total GPUs', unit: 'count' },
	{ name: 'maxCpuPerSandbox', label: 'CPU per sandbox', unit: 'vCPUs' },
	{ name: 'maxMemoryPerSandbox', label: 'Memory per sandbox', unit: 'GiB' },
	{ name: 'maxDiskPerSandbox', label: 'Disk per sandbox', unit: 'GiB' },
] as const satisfies readonly QuotaTierInput<QuotaTierLimitKey>[];

const VERIFIED_EMAIL_REQUIREMENT = 'Verified email';
const NO_REQUIREMENTS = 'No requirements';
const SUMMARY_SEPARATOR = ' · ';

export function quotaTierSummary(tier: QuotaTier): string {
	const requirements = [
		tier.requiresVerifiedEmail ? VERIFIED_EMAIL_REQUIREMENT : null,
		...QUOTA_TIER_DEPOSIT_FIELDS.map((field) =>
			tier[field.name] > 0
				? `${formatUsd(centsToMicroUsd(tier[field.name]))} ${field.label.toLowerCase()}`
				: null
		),
	].filter((requirement) => requirement !== null);
	return requirements.length > 0
		? requirements.join(SUMMARY_SEPARATOR)
		: NO_REQUIREMENTS;
}

export function appendedQuotaTier(tiers: readonly QuotaTier[]): QuotaTier[] {
	const last = tiers.at(-1);
	if (!last) return [...tiers];
	return [
		...tiers,
		{
			...last,
			tier: last.tier + 1,
			classLimits: last.classLimits.map((limits) => ({ ...limits })),
		},
	];
}

export function replacedQuotaTier(
	tiers: readonly QuotaTier[],
	replacement: QuotaTier
): QuotaTier[] {
	return tiers.map((tier) =>
		tier.tier === replacement.tier ? replacement : tier
	);
}
