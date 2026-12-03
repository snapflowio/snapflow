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
export const AUTOMATIC_LOCATION_LABEL = 'Automatic (nearest)';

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

export function joinDetails(parts: readonly string[]) {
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

export const ResourceState = {
	Running: 'Running',
	Stopped: 'Stopped',
	Online: 'Online',
	Offline: 'Offline',
	Listed: 'Listed',
	Benchmarking: 'Benchmarking',
} as const;

type ResourceState = (typeof ResourceState)[keyof typeof ResourceState];

export const STATE_TONE = {
	[ResourceState.Running]: 'success',
	[ResourceState.Stopped]: 'neutral',
	[ResourceState.Online]: 'success',
	[ResourceState.Offline]: 'error',
	[ResourceState.Listed]: 'success',
	[ResourceState.Benchmarking]: 'warning',
} as const satisfies Record<ResourceState, UiBadgeTone>;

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

export const [HOST_MACHINE, , , SERVER_MACHINE, OFFLINE_MACHINE] = MACHINES;

export const FITTING_MACHINES = MACHINES.filter((machine) => machine.gpu);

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

export const PLACEMENT_KINDS = [
	'Any matching machine',
	'Specific machine',
] as const;

const MAX_PRICE = 0.8;

export const PLACEMENT_LIMITS = [
	['Category', 'GPU'],
	['Tier', `${MachineTier.Verified} or better`],
	['Location', 'Europe'],
	['Runs', 'Until stopped'],
	['On machine loss', 'Move'],
	['Max price', hourly(MAX_PRICE)],
] as const;

export const REQUIREMENTS = [
	['vCPU', '8'],
	['Memory', gib(16)],
	['Storage', gib(40)],
	['GPU', 'Any'],
	['Runs', 'Until stopped'],
	['Location', AUTOMATIC_LOCATION_LABEL],
] as const;

export const RESOURCE_CHIPS = [
	'8 vCPU',
	`${gib(16)} RAM`,
	`${gib(40)} disk`,
	'1 GPU',
] as const;

export const SANDBOX_PORTS = ['3000 HTTP', '25565 TCP', '27015 UDP'] as const;
export const SANDBOX_VERSIONS = ['1.4.2', '1.4.1', '1.3.0'] as const;
export const SANDBOX_PROTOCOL = 'HTTPS';

export const SANDBOX = {
	name: 'api-preview',
	state: ResourceState.Running,
	image: 'ghcr.io/acme/api:1.4.2',
	machine: HOST_MACHINE,
	price: customerPrice(HOST_MACHINE.hostPrice),
	address: 'api-preview.snapflow.run',
	volume: joinDetails(['data', gib(20)]),
	snapshots: joinDetails(['Nightly', '7 kept']),
} as const;

export const SANDBOX_DETAILS = [
	['Ports', joinDetails(SANDBOX_PORTS)],
	['Address', SANDBOX.address],
	['Volume', SANDBOX.volume],
	['Snapshots', SANDBOX.snapshots],
	['Versions', joinDetails(SANDBOX_VERSIONS)],
] as const;

export const WORKLOADS = [
	{
		name: 'nightly-report',
		detail: 'Exited 0 · 4m 12s',
		state: ResourceState.Stopped,
	},
	{ name: SANDBOX.name, detail: 'Up 6 days', state: SANDBOX.state },
] as const;

export const RECOVERY = {
	workload: 'worker-batch',
	from: OFFLINE_MACHINE,
	to: SERVER_MACHINE,
	note: 'Moved from its latest backup',
} as const;

export const HOST_LISTING = {
	machine: HOST_MACHINE,
	state: ResourceState.Listed,
	price: HOST_MACHINE.hostPrice,
	interruptiblePrice: 0.36,
	wallet: '0x7a3f…e91c',
	network: 'USDC on Base',
} as const;

export const ENROLLMENT = {
	code: 'K7QX-4M2P',
	state: ResourceState.Benchmarking,
	checks: ['KVM', 'NVIDIA driver', 'Network'],
} as const;

export const MACHINE_LIMITS = [
	{ label: 'vCPU', used: 24, total: HOST_MACHINE.vcpu, unit: 'vCPU' },
	{ label: 'Memory', used: 48, total: HOST_MACHINE.memoryGiB, unit: 'GiB' },
	{ label: 'Storage', used: 400, total: 1000, unit: 'GiB' },
] as const;

export const MACHINE_CONTROL = {
	state: ResourceState.Online,
	available: 'Available for new work',
	currentWork: SANDBOX.name,
	cpuInUse: 31,
} as const;

export function limitLabel(used: number, total: number, unit: string) {
	return `${COUNT_FORMAT.format(used)} of ${COUNT_FORMAT.format(total)} ${unit}`;
}

export function shareOf(used: number, total: number) {
	return `${(used / total) * PERCENT}%`;
}
