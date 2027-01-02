/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PUBLIC_PRICING } from '@snapflow/schemas/billing/constants/public-pricing.constants';
import { HOURS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { LandingSection } from '@/constants/paths';

const MINIMUM_WITHDRAWAL_DELAY_HOURS =
	PUBLIC_PRICING.ESCROW_MIN_WITHDRAWAL_DELAY_DAYS * HOURS_PER_DAY;

export const HERO_COPY = {
	statement: 'Deploy anything.',
	qualifier: 'Powered by many.',
	lead: 'Snapflow runs your apps, databases and sandboxes on a marketplace of independently operated machines. Push from Git or ship a Docker image, and pay by the second for the machine it runs on.',
	primaryAction: 'Get Started',
	secondaryAction: 'Read the docs',
} as const;

export const COMMUNITY_COPY = {
	label: 'Community',
	statement: 'Public beta.',
	qualifier: 'Build it with us.',
	lead: 'Snapflow is in public beta. Join the Discord for launch news, feedback threads, and a direct line to the team.',
	action: 'Join the Discord',
} as const;

export const FEATURES_COPY = {
	statement: 'One platform.',
	qualifier: 'Many machines.',
	navLabel: 'Product',
	action: 'Learn more',
	panels: [
		{
			id: 'features-apps',
			label: 'Apps',
			heading: 'Push code, get a URL',
			lead: 'Deploy apps, databases and one-click templates from Git, a Docker image or a Compose file.',
			stageLabel:
				'Isolated sandboxes glow with running work, snapshots freeze their light into tiles, and a tile restores a sandbox.',
			features: [
				[
					'Deploys without downtime',
					'Each deploy starts the new version before the old one stops, and earlier versions stay one click away.',
				],
				[
					'Databases with backups',
					'Start Postgres, MySQL, MongoDB, Redis and more, with scheduled backups to any S3-compatible bucket.',
				],
				[
					'600+ templates',
					'Ghost, n8n, Plausible, Uptime Kuma and hundreds more, deployed in one click.',
				],
			],
		},
		{
			id: 'features-sandboxes',
			label: 'Sandboxes',
			heading: 'Sandboxes for agents and jobs',
			lead: 'Create short-lived sandboxes from your own code with the TypeScript SDK.',
			stageLabel:
				'TypeScript SDK code creates a sandbox, runs a command on its cores, and opens a preview port.',
			features: [
				[
					'Commands and shells',
					'Run commands, follow logs, and open persistent sessions and PTYs.',
				],
				[
					'Files and Git',
					'Move files and run Git operations inside the sandbox.',
				],
				[
					'Put it online',
					'Expose HTTP, TCP, or UDP ports on a Snapflow address or your own domain.',
				],
			],
		},
		{
			id: 'features-marketplace',
			label: 'Marketplace',
			heading: 'You choose what matters',
			lead: 'Choose the resources and location. Snapflow shows the machines that fit, nearest first.',
			stageLabel:
				'A request lands and a ring of light spreads until the nearest machine that fits inside the limit catches it.',
			features: [
				[
					'Choose what it needs',
					'Set the CPU, memory, and storage it needs. GPUs are coming soon.',
				],
				[
					'One all-in price',
					'Every machine that fits shows one hourly price before you start.',
				],
				[
					'Placed for you',
					'Pick a machine yourself or let Snapflow place it within your limits.',
				],
			],
		},
		{
			id: 'features-hosts',
			label: 'Hosts',
			heading: 'Put your spare compute to work',
			lead: 'Install Snapflow, choose how much of the machine to make available, and set your price.',
			stageLabel:
				'Machines join and light up as they run work, and their output collects into a pool that settles into payouts.',
			features: [
				[
					'Connect your machine',
					'Install Snapflow on Linux or Windows (beta) and link the machine to your account with a one-time code.',
				],
				[
					'Set its limits',
					'Choose how much CPU, memory, and storage Snapflow can use.',
				],
				[
					'Paid in USDC',
					'Set your own CPU, memory and disk rates. Snapflow pays you those rates in USDC on Base.',
				],
			],
		},
	],
} as const;

export const CAPACITY_COPY = {
	statement: 'Capacity that grows',
	qualifier: 'with every host.',
	action: 'Become a host',
	mapLabel:
		'A world map of machines. New machines light up as they come online, and each request is caught by the nearest machine.',
	points: [
		[
			'Machines worldwide',
			'Hosts run Snapflow on their own hardware, wherever they are.',
		],
		[
			'Located by IP',
			'Each machine gets its location from its IP address, so you can see where your app will run.',
		],
		[
			'Nearest first',
			'Apps and sandboxes go to the closest machine that fits your limits.',
		],
		[
			'Checked before you rent',
			'Snapflow benchmarks every machine before customers can rent it.',
		],
	],
} as const;

export const USDC_COPY = {
	statement: 'Pay for what you run.',
	qualifier: 'Settled in USDC on Base.',
	action: 'Add funds',
	streamLabel:
		'Glass USDC coins tumble slowly in a diagonal stream, flipping one after another like a wave.',
	points: [
		[
			'Escrow on Base',
			'Deposit USDC into an on-chain escrow contract. Your balance stays yours until you use it.',
		],
		[
			'Pay per use',
			'You pay one Snapflow price by the second while your apps and sandboxes run, and only for disk when stopped.',
		],
		[
			'Withdraw any time',
			`Take out unused USDC whenever you like. Withdrawals unlock after a delay of at least ${MINIMUM_WITHDRAWAL_DELAY_HOURS} hours.`,
		],
		[
			'Hosts earn USDC',
			'Snapflow pays hosts every day to their own payout address. Our fee is added on top of their rates, never taken out.',
		],
	],
} as const;

export const SECURITY_COPY = {
	statement: 'Isolated from day one.',
	qualifier: 'For guests and hosts alike.',
	action: 'Become a host',
	sceneLabel:
		'A grey host machine carries six glass enclosures, each holding a purple sandbox. Now and then one sandbox sends a probe of light that meets its own glass wall and fades, leaving the host and the other sandboxes untouched.',
	groups: [
		{
			label: 'Your code',
			points: [
				[
					'A machine of its own',
					"Every app and sandbox gets a microVM with its own kernel, unless you allow container isolation. Other guests on the same host can't see or reach it.",
				],
				[
					'You choose where it runs',
					'Pick the locations and the lowest trust tier you accept, or name one machine yourself.',
				],
			],
		},
		{
			label: 'Your machine',
			points: [
				[
					'Guests stay in their box',
					'Each guest is jailed as an unprivileged user with hard CPU, memory and disk limits. None of your folders are shared in.',
				],
				[
					'Your network stays yours',
					"Guests can't reach your LAN, your router or each other. Outbound mail is blocked and bandwidth is capped.",
				],
			],
		},
	],
} as const;

export const HOSTS_COPY = {
	statement: 'Your idle machines,',
	qualifier: 'earning in USDC.',
	action: 'Become a host',
	fieldLabel:
		'A field of grey machines. Idle machines wake one by one as purple light fills their cores, and thin threads of light carry earnings from each running machine to a single payout point.',
	points: [
		{
			title: 'Install with one command',
			body: 'Copy it from the dashboard for Linux or Windows (beta). The daemon checks virtualization, benchmarks the machine and updates itself from signed releases.',
		},
		{
			title: 'List it at your rates',
			body: 'List each machine and set your own CPU, memory and disk rates. Snapflow pays you those rates for every second your machine runs work.',
		},
		{
			title: 'Paid in USDC',
			body: `Earnings are locked for ${PUBLIC_PRICING.SUPPLIER_EARNINGS_LOCK_HOURS} hours, then paid to your payout wallet on Base every day. You can also withdraw them any time.`,
		},
		{
			title: 'Safe by design',
			body: 'Every guest is jailed and kept off your LAN with capped bandwidth. ',
			link: {
				label: 'How isolation works →',
				href: `#${LandingSection.SECURITY}`,
			},
		},
	],
} as const;

export const CLOSING_COPY = {
	statement: 'Bring your app.',
	qualifier: 'Let it flow.',
	lead: 'Many independent machines, one place to deploy your apps, databases and sandboxes.',
	action: 'Get early access',
} as const;
