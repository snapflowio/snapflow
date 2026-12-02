/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { formatUsd, PRICING } from '@/data/pricing';

export const HERO_COPY = {
	statement: 'Deploy apps.',
	qualifier: 'Powered by many.',
	lead: 'Snapflow is a marketplace of independently operated machines. Compare them, pick one, and deploy—for quick jobs, temporary sandboxes, always-on apps, and everything in between.',
	primaryAction: 'Get Started',
	secondaryAction: 'Read the docs',
} as const;

export const PROBLEM_COPY = {
	statement: 'Spare compute is everywhere.',
	qualifier: 'A lot of it goes unused.',
	items: [
		[
			'Good machines sit unused',
			'Useful CPU and GPU capacity is already everywhere in homes, offices, and more; but most platforms were never built to use it.',
		],
		[
			'Most clouds stop at their own fleet.',
			"Capacity outside a provider's regions, hardware catalog, and infrastructure remains out of reach.",
		],
		[
			'Not every machine will do.',
			'Apps have requirements. Machines have limits. You need to see the specs, the price, and who runs a machine before you trust it with work.',
		],
		[
			'Machines come and go. Apps should not.',
			'Machines can slow down, disconnect, or disappear. The platform has to detect failures and recover workloads somewhere else.',
		],
	],
} as const;

export const MARKETPLACE_COPY = {
	statement: 'Many machines.',
	qualifier: 'One marketplace.',
	lead: 'Hosts list their machines and set their own prices. You compare them in one place and pick where each workload runs—or let the API place it within your limits.',
} as const;

export const REQUIREMENTS_COPY = {
	statement: 'You choose',
	qualifier: 'what matters.',
	lead: 'Choose the resources, location, and how long it should run. Snapflow shows the machines that fit, each with one all-in hourly price, before you start.',
} as const;

export const CAPABILITIES_COPY = {
	statement: 'From quick jobs',
	qualifier: 'to always-on apps.',
	items: [
		[
			'Run it once or keep it online.',
			'Start a job that stops when it is done, or keep an app, API, or game server running.',
		],
		[
			'Choose what it needs.',
			'Set the CPU, memory, and storage, and add a GPU when needed. Then compare the machines that fit, nearest first.',
		],
		[
			'Work inside it.',
			'Run commands, open a shell, follow logs, and move files through the SDK.',
		],
		[
			'Put it online.',
			'Expose HTTP, TCP, or UDP ports. Use a Snapflow address or your own domain, with public or protected access.',
		],
		[
			'Keep data between runs.',
			'Attach a volume, take snapshots, and schedule backups you can restore.',
		],
		[
			'Update without starting over.',
			'Roll out a new container image, keep earlier versions, and return to one when needed.',
		],
	],
} as const;

export const SDK_COPY = {
	statement: 'Dashboard or API.',
	qualifier: 'Same platform.',
} as const;

export const TERMINAL_COPY = {
	title: 'snapflow://network · connected',
	install: 'pnpm add @snapflow/sdk',
	installed: '> @snapflow/sdk installed',
	keyLoaded: '> API key loaded',
	run: 'node create-sandbox.mjs',
	planning: '> Planning sandbox...',
	running: 'api running.',
	usageLabel: 'Usage tracking:',
	usageValue: 'ON',
	priceLabel: 'Price:',
	priceValue: 'LOCKED',
	footerLeft: 'SDK controls',
	footerCenter: 'SF-SDK',
	footerRight: 'Network Live',
	phrases: [
		'await sandbox.run("npm test")',
		'await sandbox.process.start(...)',
		'await sandbox.exposures.create(...)',
		'await sandbox.snapshots.create(...)',
		'await sandbox.stop()',
		'await sandbox.start()',
	],
} as const;

export const OWNERS_COPY = {
	statement: 'Put your spare compute',
	qualifier: 'to work.',
	lead: 'Install Snapflow, choose how much of the machine to make available, set your price, and pause it whenever you need it back.',
	steps: [
		{
			title: 'Connect',
			scene: 'connect',
			heading: 'Connect your machine.',
			paragraphs: [
				'Install Snapflow and link the machine to your account with a one-time code.',
				'Snapflow benchmarks the machine before it is listed for work.',
			],
		},
		{
			title: 'Limits',
			scene: 'limits',
			heading: 'Set its limits.',
			paragraphs: [
				'Choose how much CPU, memory, storage, and supported GPU capacity Snapflow can use.',
				'On supported machines, sandboxes run in microVMs separate from the machine and one another.',
			],
		},
		{
			title: 'Control',
			scene: 'control',
			heading: 'Choose when it works.',
			paragraphs: [
				'Make the machine available when it suits you, and pause new work when you need the machine back.',
				'See its status, current work, and resource use from the dashboard.',
			],
		},
	],
} as const;

export const HOSTS_COPY = {
	statement: 'Your machine. Your price.',
	qualifier: 'Paid in USDC.',
	lead: 'Rent out a Linux machine for isolated sandboxes. Prices are in dollars and paid in USDC on Base.',
	facts: [
		[
			'Your price',
			'Set one hourly price for the whole machine and a lower interruptible rate, and keep 100% of both.',
		],
		[
			'Customers',
			`They pay your price plus a ${PRICING.FEE_PERCENT}% Snapflow fee, billed by the second from a USDC escrow. Deposits start at ${formatUsd(PRICING.MINIMUM_DEPOSIT_USD)}.`,
		],
		[
			'Payouts',
			`USDC on Base, sent to a wallet only you control. Payouts start at ${formatUsd(PRICING.HOST_PAYOUT_MINIMUM_USD)}.`,
		],
		['Your own machines', 'Running sandboxes on machines you own is free.'],
	],
	requirement: 'Runs on Linux (x86_64 or arm64) with KVM',
	requirementLink: 'Full requirements in the FAQ →',
} as const;

export const CLOSING_COPY = {
	statement: 'Bring your app.',
	qualifier: 'Let it flow.',
	lead: 'Many independent machines, one place to deploy. Pick one yourself or let the API place it within your limits.',
	action: 'Get early access',
} as const;
