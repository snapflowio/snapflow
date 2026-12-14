/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const HERO_COPY = {
	statement: 'Deploy apps.',
	qualifier: 'Powered by many.',
	lead: 'Snapflow is a marketplace of independently operated machines. Compare them, pick one, and deploy for quick jobs, temporary sandboxes, always-on apps, and everything in between.',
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
	statement: 'Many machines.',
	qualifier: 'One marketplace.',
	navLabel: 'Product',
	action: 'Learn more',
	panels: [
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
					'Set the CPU, memory, and storage, and add a GPU when needed.',
				],
				[
					'One all-in price',
					'Every machine that fits shows one hourly price before you start.',
				],
				[
					'Placed for you',
					'Pick a machine yourself or let the API place it within your limits.',
				],
			],
		},
		{
			id: 'features-sandboxes',
			label: 'Sandboxes',
			heading: 'From quick jobs to always-on apps',
			lead: 'Start a job that stops when it is done, or keep an app, API, or game server running.',
			stageLabel:
				'Isolated sandboxes glow with running work, snapshots freeze their light into tiles, and a tile restores a sandbox.',
			features: [
				[
					'Work inside it',
					'Run commands, open a shell, follow logs, and move files through the SDK.',
				],
				[
					'Keep data between runs',
					'Attach a volume, take snapshots, and schedule backups you can restore.',
				],
				[
					'Update without starting over',
					'Roll out a new container image, keep earlier versions, and return to one when needed.',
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
					'Install Snapflow and link the machine to your account with a one-time code.',
				],
				[
					'Set its limits',
					'Choose how much CPU, memory, storage, and supported GPU capacity Snapflow can use.',
				],
				[
					'Paid in USDC',
					'Set one hourly price for the whole machine and keep everything you charge, paid on Base less a network fee per payout.',
				],
			],
		},
		{
			id: 'features-sdk',
			label: 'SDK',
			heading: 'Dashboard or API. Same platform.',
			lead: 'Create and control sandboxes from your own code with the TypeScript SDK.',
			stageLabel:
				'TypeScript SDK code creates a sandbox, runs a command on its cores, and opens a preview port.',
			features: [
				[
					'Run it once or keep it online',
					'Start a job that stops when it is done, or keep a service running.',
				],
				[
					'Put it online',
					'Expose HTTP, TCP, or UDP ports on a Snapflow address or your own domain.',
				],
				[
					'Files, Git, and shells',
					'Move files, run Git operations, and open persistent sessions and PTYs.',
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
			'Each machine gets its location from its IP address, so you can see where your sandbox will run.',
		],
		[
			'Nearest first',
			'Sandboxes go to the closest machine that fits your limits.',
		],
		[
			'Bring your own machines',
			'Connect machines you own and run your sandboxes on them at no charge.',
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
			"Sandboxes draw from your balance only while they run, at the host's price plus a 20% markup.",
		],
		[
			'Withdraw any time',
			'Take out unused USDC whenever you like. Withdrawals unlock after a 48 hour delay.',
		],
		[
			'Hosts earn USDC',
			'Hosts are paid to their own payout address. Running on your own machines is free.',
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
					"Every sandbox is a microVM with its own kernel. Other guests on the same host can't see or reach it.",
				],
				[
					'Private by choice',
					'Private snapshots are only cached on machines you own, and you can run on your own machines at no charge.',
				],
			],
		},
		{
			label: 'Your machine',
			points: [
				[
					'Guests stay in their box',
					'Each VM is jailed as an unprivileged user with hard CPU, memory and disk limits. None of your folders are shared in.',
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
			body: 'Copy it from the dashboard. The daemon checks for KVM, benchmarks the machine and updates itself from signed releases.',
		},
		{
			title: 'List it at your rates',
			body: 'List each machine and set your own CPU, memory and disk rates. You keep everything you charge, less a network fee per payout; renters pay the fee on top.',
		},
		{
			title: 'Paid in USDC',
			body: 'Earnings settle from the escrow on Base to your payout wallet once they reach the payout minimum.',
		},
		{
			title: 'Safe by design',
			body: 'Every guest is a jailed microVM, kept off your LAN with capped bandwidth. ',
			link: { label: 'How isolation works →', href: '#security' },
		},
	],
} as const;

export const CLOSING_COPY = {
	statement: 'Bring your app.',
	qualifier: 'Let it flow.',
	lead: 'Many independent machines, one place to deploy. Pick one yourself or let the API place it within your limits.',
	action: 'Get early access',
} as const;
