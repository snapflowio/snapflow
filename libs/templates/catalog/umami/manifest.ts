/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { defineTemplate } from '../../src/define-template.js';

const WEB_PORT = 3000;
const ADMIN_USER = 'admin';
const POSTGRES_SOCKET_DIRECTORY = '/run/postgresql';

export const umami = defineTemplate({
	id: 'umami',
	version: {
		app: '3.5.1',
		upstream: 'https://github.com/umami-software/umami/releases/tag/v3.5.1',
	},
	image: { kind: 'build' },
	presentation: {
		name: 'Umami',
		tagline: 'Privacy-friendly Google Analytics alternative',
		description:
			'Umami is simple, cookie-free web analytics: page views, visitors, referrers, events and funnels for all your sites in one dashboard. It ships with its own PostgreSQL database inside the deployment, reachable only from Umami.',
		category: 'monitoring',
		tags: ['analytics', 'privacy', 'web'],
		links: [{ label: 'Umami docs', url: 'https://umami.is/docs' }],
		availability: 'published',
		monochromeIcon: true,
		instructions: [
			'Sign in at the web address as admin with the password shown under credentials.',
			'Add a website and paste its tracking code into your site.',
			'The web address is public because the tracking script and event endpoint must be reachable from every visitor.',
		],
	},
	licences: [
		{
			id: 'umami',
			subject: 'application',
			name: 'MIT License',
			spdx: 'MIT',
			url: 'https://github.com/umami-software/umami/blob/master/LICENSE',
			acceptance: { required: false },
		},
		{
			id: 'postgresql',
			subject: 'application',
			name: 'PostgreSQL License',
			spdx: 'PostgreSQL',
			url: 'https://www.postgresql.org/about/licence/',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 2 },
		memoryGiB: { minimum: 1, recommended: 2 },
		diskGiB: { minimum: 3, recommended: 3 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'generated',
			name: 'adminPassword',
			label: 'Administrator password',
			description: 'Replaces the default admin password on first start.',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 24,
			reveal: true,
		},
		{
			kind: 'generated',
			name: 'appSecret',
			label: 'Session signing secret',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 64,
			reveal: false,
		},
	],
	runtime: {
		env: {
			APP_SECRET: { kind: 'input', input: 'appSecret' },
			UMAMI_ADMIN_PASSWORD: { kind: 'input', input: 'adminPassword' },
		},
	},
	volumes: [
		{
			name: 'postgres',
			mountPath: '/var/lib/postgresql',
			sizeGiB: { minimum: 1, default: 5, maximum: 200 },
			description: 'The PostgreSQL database with all websites and events.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Umami',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			policy: { protocol: 'http', visibility: 'public' },
		},
	],
	workload: {
		stopSignal: 'SIGTERM',
		stopGracePeriodSeconds: 60,
		restartPolicy: { kind: 'on-failure' },
		save: {
			prepare: [
				{
					kind: 'exec',
					command: [
						'psql',
						'--no-psqlrc',
						'--quiet',
						`--host=${POSTGRES_SOCKET_DIRECTORY}`,
						'--username=postgres',
						'--dbname=postgres',
						'--command=CHECKPOINT',
					],
				},
			],
			resume: [],
			timeoutSeconds: 60,
		},
		readiness: {
			probe: {
				kind: 'http',
				port: WEB_PORT,
				path: '/api/heartbeat',
				expectStatus: 200,
			},
			startGraceSeconds: 300,
			intervalSeconds: 5,
		},
		autoStop: 'never',
	},
	externalProbe: {
		kind: 'http',
		exposure: 'web',
		path: '/api/heartbeat',
		expectStatus: 200,
	},
	outputs: [
		{
			id: 'webUrl',
			label: 'Web address',
			kind: 'url',
			value: { kind: 'exposure', exposure: 'web', field: 'url' },
			copyable: true,
		},
		{
			id: 'adminUser',
			label: 'Administrator user',
			kind: 'text',
			value: { kind: 'literal', value: ADMIN_USER },
			copyable: true,
		},
		{
			id: 'adminPassword',
			label: 'Administrator password',
			kind: 'credential',
			value: { kind: 'input', input: 'adminPassword' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'same-major' },
});
