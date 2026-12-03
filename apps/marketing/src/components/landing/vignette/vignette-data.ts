/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { formatUsd, PRICING } from '@/data/pricing';
import type { UiIconName } from './ui-icon-paths';
import type { UiBadgeTone } from './ui-styles';

const PERCENT = 100;
const BASIS_POINTS_PER_PERCENT = 100;
const MAX_PERCENT_DIGITS = 2;
const DISPLAY_LOCALE = 'en-US';
const DETAIL_SEPARATOR = ' · ';
const PERCENT_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE, {
	maximumFractionDigits: MAX_PERCENT_DIGITS,
});
const COUNT_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE);

export const HOURLY_UNIT = '/h';
const NO_GPU_LABEL = 'None';

export function customerPrice(hostPrice: number) {
	return hostPrice * (1 + PRICING.FEE_PERCENT / PERCENT);
}

export function hourly(amount: number) {
	return `${formatUsd(amount)}${HOURLY_UNIT}`;
}

export function gib(amount: number) {
	return `${COUNT_FORMAT.format(amount)} GiB`;
}

export function percentFromBasisPoints(basisPoints: number) {
	return `${PERCENT_FORMAT.format(basisPoints / BASIS_POINTS_PER_PERCENT)}%`;
}

function joinDetails(parts: readonly string[]) {
	return parts.join(DETAIL_SEPARATOR);
}

const MachineTier = {
	Verified: 'Verified',
	Community: 'Community',
	Datacenter: 'Datacenter',
} as const;

type MachineTier = (typeof MachineTier)[keyof typeof MachineTier];

export const TIER_TONE = {
	[MachineTier.Verified]: 'success',
	[MachineTier.Community]: 'neutral',
	[MachineTier.Datacenter]: 'neutral',
} as const satisfies Record<MachineTier, UiBadgeTone>;

export function formatGpu(gpu: { model: string; memoryGiB: number } | null) {
	return gpu
		? joinDetails([`1 × ${gpu.model}`, gib(gpu.memoryGiB)])
		: NO_GPU_LABEL;
}

export const MACHINES = [
	{
		name: 'atlas-7950x',
		tier: MachineTier.Verified,
		gpu: { model: 'RTX 4090', memoryGiB: 24 },
		vcpu: 32,
		memoryGiB: 64,
		location: 'Frankfurt, Germany',
		reliabilityBasisPoints: 9962,
		hostPrice: 0.61,
	},
	{
		name: 'vale-xeon',
		tier: MachineTier.Datacenter,
		gpu: null,
		vcpu: 48,
		memoryGiB: 192,
		location: 'Zurich, Switzerland',
		reliabilityBasisPoints: 9994,
		hostPrice: 0.39,
	},
	{
		name: 'harbor-5900x',
		tier: MachineTier.Community,
		gpu: { model: 'RTX 3090', memoryGiB: 24 },
		vcpu: 24,
		memoryGiB: 64,
		location: 'Amsterdam, Netherlands',
		reliabilityBasisPoints: 9893,
		hostPrice: 0.34,
	},
	{
		name: 'loft-epyc',
		tier: MachineTier.Datacenter,
		gpu: null,
		vcpu: 64,
		memoryGiB: 256,
		location: 'Paris, France',
		reliabilityBasisPoints: 9987,
		hostPrice: 0.44,
	},
	{
		name: 'kiln-7700',
		tier: MachineTier.Community,
		gpu: null,
		vcpu: 16,
		memoryGiB: 32,
		location: 'Lyon, France',
		reliabilityBasisPoints: 9912,
		hostPrice: 0.18,
	},
	{
		name: 'orchard-14900k',
		tier: MachineTier.Verified,
		gpu: { model: 'RTX 4080', memoryGiB: 16 },
		vcpu: 32,
		memoryGiB: 96,
		location: 'Warsaw, Poland',
		reliabilityBasisPoints: 9941,
		hostPrice: 0.52,
	},
	{
		name: 'cinder-7800x3d',
		tier: MachineTier.Community,
		gpu: { model: 'RTX 4070 Ti', memoryGiB: 12 },
		vcpu: 16,
		memoryGiB: 32,
		location: 'Madrid, Spain',
		reliabilityBasisPoints: 9871,
		hostPrice: 0.29,
	},
] as const;

export const [HOST_MACHINE] = MACHINES;

export const MARKETPLACE_COLUMNS = [
	'Machine',
	'GPU',
	'vCPU',
	'RAM',
	'Location',
	'Reliability',
	'Price',
] as const;

export const DASHBOARD_MODES = ['Deploy', 'Host'] as const;

export const ORGANIZATION_NAME = 'Acme';

type SidebarItem = { label: string; icon: UiIconName };

export const SIDEBAR_GROUPS = [
	{
		label: 'Compute',
		items: [
			{ label: 'Sandboxes', icon: 'terminal' },
			{ label: 'Snapshots', icon: 'image' },
			{ label: 'Volumes', icon: 'database' },
			{ label: 'Marketplace', icon: 'cpu' },
		],
	},
	{
		label: 'Configuration',
		items: [
			{ label: 'Registries', icon: 'hex' },
			{ label: 'Secrets', icon: 'key' },
		],
	},
	{ label: null, items: [{ label: 'Billing', icon: 'credit' }] },
] as const satisfies readonly {
	label: string | null;
	items: readonly SidebarItem[];
}[];

export const ACTIVE_SIDEBAR_ITEM = 'Marketplace';
