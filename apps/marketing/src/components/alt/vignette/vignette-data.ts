/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { formatUsd, PRICING } from '@/data/pricing';

const PERCENT = 100;
const HOURLY_SUFFIX = '/h';
const NO_GPU = '—';
const DETAIL_SEPARATOR = ' · ';

export function hourly(amount: number) {
	return `${formatUsd(amount)}${HOURLY_SUFFIX}`;
}

export function customerPrice(hostPrice: number) {
	return hostPrice * (1 + PRICING.FEE_PERCENT / PERCENT);
}

export const MACHINE_COLUMNS = [
	'Machine',
	'GPU',
	'vCPU',
	'RAM',
	'Location',
	'Reliability',
	'Price',
] as const;

export const MACHINES = [
	{
		name: 'atlas-7950x',
		gpu: 'RTX 4090',
		vcpu: 32,
		memoryGiB: 64,
		location: 'Frankfurt, DE',
		reliability: '99.6%',
		price: 0.61,
	},
	{
		name: 'orchard-14900k',
		gpu: 'RTX 4080',
		vcpu: 32,
		memoryGiB: 96,
		location: 'Warsaw, PL',
		reliability: '99.4%',
		price: 0.52,
	},
	{
		name: 'loft-epyc',
		gpu: NO_GPU,
		vcpu: 64,
		memoryGiB: 256,
		location: 'Paris, FR',
		reliability: '99.8%',
		price: 0.44,
	},
	{
		name: 'harbor-5900x',
		gpu: 'RTX 3090',
		vcpu: 24,
		memoryGiB: 64,
		location: 'Amsterdam, NL',
		reliability: '98.9%',
		price: 0.34,
	},
	{
		name: 'kiln-7700',
		gpu: NO_GPU,
		vcpu: 16,
		memoryGiB: 32,
		location: 'Lyon, FR',
		reliability: '99.1%',
		price: 0.18,
	},
] as const;

export const SELECTED_MACHINE = MACHINES[0];

export const SIDEBAR_MODES = ['Deploy', 'Host'] as const;

export const SIDEBAR_NAV = [
	{ label: 'Sandboxes', icon: 'box' },
	{ label: 'Machines', icon: 'server' },
	{ label: 'Snapshots', icon: 'camera' },
	{ label: 'Volumes', icon: 'drive' },
	{ label: 'Billing', icon: 'wallet' },
] as const;

export const ACTIVE_NAV = 'Machines';

export const REQUIREMENTS = [
	['vCPU', '8'],
	['Memory', '16 GiB'],
	['Storage', '40 GiB'],
	['GPU', 'RTX 4090'],
	['Location', 'Nearest first'],
	['Runs', 'Until stopped'],
] as const;

export const FITTING_MACHINES = MACHINES.filter(
	(machine) => machine.gpu !== NO_GPU
).slice(0, 3);

export const SANDBOX_PORTS = ['3000 HTTP', '25565 TCP', '27015 UDP'] as const;
export const SANDBOX_ADDRESS = 'api-preview.snapflow.run';
export const SANDBOX_VERSIONS = ['1.4.2', '1.4.1', '1.3.0'] as const;

export const SANDBOX = {
	name: 'api-preview',
	status: 'Running',
	image: 'ghcr.io/acme/api:1.4.2',
	machine: SELECTED_MACHINE.name,
	location: SELECTED_MACHINE.location,
	price: customerPrice(SELECTED_MACHINE.price),
	details: [
		['Ports', SANDBOX_PORTS.join(DETAIL_SEPARATOR)],
		['Address', SANDBOX_ADDRESS],
		['Volume', 'data · 20 GiB'],
		['Snapshots', 'Nightly · 7 kept'],
		['Versions', SANDBOX_VERSIONS.join(DETAIL_SEPARATOR)],
	],
} as const;

export const HOST_LISTING = {
	machine: SELECTED_MACHINE.name,
	status: 'Listed',
	price: SELECTED_MACHINE.price,
	interruptiblePrice: 0.36,
	wallet: '0x7a3f…e91c',
	network: 'USDC on Base',
} as const;
