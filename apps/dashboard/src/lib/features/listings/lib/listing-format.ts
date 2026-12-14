/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type GpuType,
	MachineCategory,
	MachineTier,
	MachineUnavailableReason,
	type ResourceShape,
} from '@snapflow/api-client';
import type { BadgeProps } from '#lib/components/ui/badge.svelte';
import { gpuTypeLabel } from '#lib/features/machines/lib/gpu-options.ts';
import { DISPLAY_LOCALE } from '#lib/utils/format.ts';

const NO_GPU_LABEL = 'None';
const COMPACT_COUNT_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE, {
	notation: 'compact',
});
const LATENCY_FRACTION_DIGITS = 1;
const LATENCY_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE, {
	maximumFractionDigits: LATENCY_FRACTION_DIGITS,
});

export const LATENCY_UNIT = {
	NANOSECONDS: 'ns',
	MICROSECONDS: 'µs',
	MILLISECONDS: 'ms',
} as const;

type LatencyUnit = (typeof LATENCY_UNIT)[keyof typeof LATENCY_UNIT];

export const MACHINE_TIER_ORDER = [
	MachineTier.Private,
	MachineTier.Community,
	MachineTier.Verified,
	MachineTier.Datacenter,
] as const satisfies readonly MachineTier[];

export const MACHINE_TIER_LABELS: Record<MachineTier, string> = {
	[MachineTier.Private]: 'Private',
	[MachineTier.Community]: 'Community',
	[MachineTier.Verified]: 'Verified',
	[MachineTier.Datacenter]: 'Datacenter',
};

const MACHINE_TIER_BADGES: Record<MachineTier, BadgeProps['variant']> = {
	[MachineTier.Private]: 'neutral',
	[MachineTier.Community]: 'neutral',
	[MachineTier.Verified]: 'success',
	[MachineTier.Datacenter]: 'neutral',
};

export const MACHINE_CATEGORY_ORDER = [
	MachineCategory.Gpu,
	MachineCategory.General,
	MachineCategory.HighMemory,
] as const satisfies readonly MachineCategory[];

const MACHINE_CATEGORY_VALUES: ReadonlySet<string> = new Set(
	Object.values(MachineCategory)
);

export function isMachineCategory(value: string): value is MachineCategory {
	return MACHINE_CATEGORY_VALUES.has(value);
}

export const MACHINE_CATEGORY_LABELS: Record<MachineCategory, string> = {
	[MachineCategory.General]: 'General',
	[MachineCategory.HighMemory]: 'High memory',
	[MachineCategory.Gpu]: 'GPU',
};

export const MACHINE_UNAVAILABLE_REASON_LABELS: Record<
	MachineUnavailableReason,
	string
> = {
	[MachineUnavailableReason.Full]: 'Full',
	[MachineUnavailableReason.Offline]: 'Offline',
	[MachineUnavailableReason.NotOffered]: 'Not offered',
	[MachineUnavailableReason.Paused]: 'Paused',
	[MachineUnavailableReason.ExposureLimited]: 'At its exposure limit',
};

export function tierBadgeVariant(tier: MachineTier): BadgeProps['variant'] {
	return MACHINE_TIER_BADGES[tier];
}

interface GpuSpec {
	gpuCount: number;
	gpuMemoryGiB: number;
	gpuType: GpuType | null;
}

export function formatGpu({
	gpuCount,
	gpuMemoryGiB,
	gpuType,
}: GpuSpec): string {
	if (gpuCount === 0 || !gpuType) return NO_GPU_LABEL;
	return `${gpuCount} × ${gpuTypeLabel(gpuType)} · ${gpuMemoryGiB} GiB`;
}

export function formatCpu(
	vcpu: number | null,
	cpuModel: string | null
): string {
	const cores = vcpu === null ? null : `${vcpu} vCPU`;
	return [cores, cpuModel].filter(Boolean).join(' · ');
}

export function formatResourceShape(shape: ResourceShape): string {
	return [
		`${shape.cpu} vCPU`,
		`${shape.memoryGiB} GiB RAM`,
		`${shape.diskGiB} GiB disk`,
		shape.gpu > 0 ? `${shape.gpu} GPU` : null,
	]
		.filter(Boolean)
		.join(' · ');
}

export function formatIops(randomReadIops: number | null): string | undefined {
	return randomReadIops === null
		? undefined
		: `${COMPACT_COUNT_FORMAT.format(randomReadIops)} IOPS`;
}

export function formatLatency(value: number, unit: LatencyUnit): string {
	return `${LATENCY_FORMAT.format(value)} ${unit}`;
}

const TIER_REASON_LABELS: Readonly<Record<string, string>> = {
	listing_not_public: 'Listing not public',
	payout_wallet_required: 'Payout wallet required',
	benchmark_missing: 'Benchmark missing',
	benchmark_expired: 'Benchmark expired',
	inventory_changed: 'Inventory changed',
	fingerprint_conflict: 'Fingerprint conflict',
	network_below_minimum: 'Network below minimum',
	disk_below_minimum: 'Disk below minimum',
	restricted: 'Restricted',
	listed_days_below_minimum: 'Listed too few days',
	uptime_below_minimum: 'Uptime below minimum',
	spot_checks_below_minimum: 'Too few spot checks',
	spot_check_failed: 'Spot check failed',
	datacenter_not_approved: 'Datacenter not approved',
	admin_tier_cap: 'Admin tier cap',
};

export function tierReasonLabel(reason: string): string {
	return TIER_REASON_LABELS[reason] ?? reason.replaceAll('_', ' ');
}
