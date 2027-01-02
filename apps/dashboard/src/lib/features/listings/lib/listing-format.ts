/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	GpuConnection,
	type GpuType,
	MachineCategory,
	MachineTier,
	MachineUnavailableReason,
	type ResourceShape,
} from '@snapflow/api-client';
import { gpuCardName } from '@snapflow/schemas/gpu/utils/gpu-catalog.util';
import type { BadgeProps } from '#lib/components/ui/badge.svelte';
import { DISPLAY_LOCALE } from '#lib/utils/format.ts';

const NO_GPU_LABEL = 'None';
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
	[MachineTier.Private]: 'Not yet eligible',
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
	[MachineUnavailableReason.TooSmall]: 'Too small',
	[MachineUnavailableReason.Offline]: 'Offline',
	[MachineUnavailableReason.NotQualified]: 'Not qualified',
	[MachineUnavailableReason.NotOffered]: 'Not offered',
	[MachineUnavailableReason.Paused]: 'Paused',
	[MachineUnavailableReason.ExposureLimited]: 'At its exposure limit',
	[MachineUnavailableReason.OutsidePlacementPolicy]:
		"Outside the project's placement rules",
	[MachineUnavailableReason.IsolationNotAllowed]:
		'Container isolation is not allowed',
	[MachineUnavailableReason.VolumeElsewhere]: 'Its volume is elsewhere',
	[MachineUnavailableReason.VolumeNotAccepted]:
		'Takes only volumes it wrote itself',
	[MachineUnavailableReason.MissingFeature]:
		'Lacks a capability you chose, such as Docker',
	[MachineUnavailableReason.GpuOnly]: 'Takes only GPU work',
	[MachineUnavailableReason.InterruptibleOnly]:
		'Its GPU takes only interruptible work',
	[MachineUnavailableReason.GpuStopped]: 'The host stopped renting its GPU',
};

export interface IsolationCopy {
	label: string;
	info: string;
}

export const VIRTUAL_MACHINE_ISOLATION_LABEL = 'Virtual machines';
export const CONTAINER_ISOLATION_LABEL = 'Container isolation';
export const ALLOW_CONTAINER_ISOLATION_LABEL = 'Allow container isolation';
export const CONTAINER_ISOLATION_LIMITS =
	'GPUs, Docker inside a sandbox, pausing and forking do not work with container isolation, and a machine takes only volumes it wrote itself.';
export const CONTAINER_ISOLATION_INFO = `This machine has no hardware virtualization. Your work runs in gVisor containers next to the work of other customers, not in its own virtual machine. That is weaker isolation. ${CONTAINER_ISOLATION_LIMITS}`;

const VIRTUAL_MACHINE_ISOLATION: IsolationCopy = {
	label: VIRTUAL_MACHINE_ISOLATION_LABEL,
	info: 'Every workload runs in its own virtual machine with its own kernel.',
};
const CONTAINER_ISOLATION: IsolationCopy = {
	label: CONTAINER_ISOLATION_LABEL,
	info: CONTAINER_ISOLATION_INFO,
};
const UNREPORTED_ISOLATION: IsolationCopy = {
	label: 'Not reported yet',
	info: 'The machine has not reported yet how it isolates workloads.',
};

export function isolationCopy(
	containerIsolation: boolean | null
): IsolationCopy {
	if (containerIsolation === null) return UNREPORTED_ISOLATION;
	return containerIsolation ? CONTAINER_ISOLATION : VIRTUAL_MACHINE_ISOLATION;
}

export const GPU_CONNECTION_LABELS: Readonly<Record<GpuConnection, string>> = {
	[GpuConnection.Shared]: 'Shared card',
	[GpuConnection.Dedicated]: 'Dedicated card',
};

export const GPU_CONNECTION_INFO: Readonly<Record<GpuConnection, string>> = {
	[GpuConnection.Shared]:
		'Runs through the NVIDIA driver of a Windows host. Speed can change while the host uses the card.',
	[GpuConnection.Dedicated]:
		'The whole card belongs to one workload while it runs.',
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
	return `${gpuCount} × ${gpuCardName(gpuType)} · ${gpuMemoryGiB} GiB`;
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
	hardware_unidentified: 'No hardware identity',
	network_below_minimum: 'Network below minimum',
	disk_below_minimum: 'Disk below minimum',
	network_below_verified: 'Network below Verified speed',
	restricted: 'Restricted',
	isolation_probe_failed: 'Isolation check failed',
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
