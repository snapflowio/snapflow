/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	EgressTier,
	type EgressTierLimits,
	type OrganizationEgressTier,
} from '@snapflow/api-client';
import { BYTES_PER_GIB } from '@snapflow/schemas/common/constants/byte.constants';
import { formatBytes } from '@snapflow/schemas/common/utils/format-bytes.util';
import { formatDate } from '#lib/utils/format.ts';
import { formatUsd } from '#lib/utils/usd.ts';

const MACHINE_LIMIT_LABEL = 'Machine limit';
const NO_VOLUME_LABEL = 'no monthly volume';

export const EGRESS_TIER_LABEL: Readonly<Record<EgressTier, string>> = {
	[EgressTier.New]: 'New',
	[EgressTier.Trusted]: 'Trusted',
	[EgressTier.Verified]: 'Verified',
};

export function egressRateLabel(bandwidthMbps: number | null): string {
	return bandwidthMbps === null
		? MACHINE_LIMIT_LABEL
		: `${bandwidthMbps} Mbit/s`;
}

function egressVolumeLabel(monthlyGib: number | null): string {
	return monthlyGib === null ? NO_VOLUME_LABEL : `${monthlyGib} GiB per month`;
}

export function egressTierSummary(limits: EgressTierLimits): string {
	return `${egressRateLabel(limits.bandwidthMbps)}, ${egressVolumeLabel(limits.monthlyGib)}`;
}

export function currentEgressLimits(
	standing: OrganizationEgressTier
): EgressTierLimits | undefined {
	return standing.tiers.find((limits) => limits.tier === standing.tier);
}

export function egressUsageBytes(standing: OrganizationEgressTier): number {
	return Number(standing.monthEgressBytes);
}

export function egressVolumeBytes(monthlyGib: number): number {
	return monthlyGib * BYTES_PER_GIB;
}

export function egressUsageText(
	standing: OrganizationEgressTier,
	monthlyGib: number
): string {
	return `${formatBytes(egressUsageBytes(standing))} of ${monthlyGib} GiB sent this month`;
}

export function egressNextStep(standing: OrganizationEgressTier): string {
	if (standing.override !== null) {
		return 'Snapflow set this tier for the organization.';
	}
	if (standing.tier !== EgressTier.New) {
		return 'For higher limits, contact Snapflow to verify the organization.';
	}
	const steps: string[] = [];
	if (Date.parse(standing.trustedEligibleAt) > Date.now()) {
		steps.push(`wait until ${formatDate(standing.trustedEligibleAt)}`);
	}
	const shortMicroUsd =
		BigInt(standing.trustedMinimumChargedMicroUsd) -
		BigInt(standing.chargedMicroUsd);
	if (shortMicroUsd > 0n) {
		steps.push(`be charged ${formatUsd(shortMicroUsd.toString())} more`);
	}
	if (standing.openAbuseCase) {
		steps.push('resolve the open abuse case');
	}
	return steps.length === 0
		? 'The organization reaches the trusted tier within a few minutes.'
		: `To reach the trusted tier, ${steps.join(' and ')}.`;
}
