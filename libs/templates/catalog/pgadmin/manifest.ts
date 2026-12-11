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

const WEB_PORT = 80;

export const pgadmin = defineTemplate({
	id: 'pgadmin',
	version: {
		app: '9.20',
		upstream: 'https://github.com/pgadmin-org/pgadmin4/releases/tag/REL-9_20',
	},
	image: {
		kind: 'upstream',
		reference:
			'dpage/pgadmin4:9.20@sha256:be5b963a2c81bef2aef121e88d0258842b9594f096d83eb95ab6b11f071e1077',
	},
	presentation: {
		name: 'pgAdmin 4',
		tagline: 'Web admin for PostgreSQL; pairs with the PostgreSQL template',
		description:
			'pgAdmin 4 is the web administration and development tool for PostgreSQL: browse schemas, run queries, view plans and manage roles and backups. Saved servers and settings are kept on a backed-up volume.',
		category: 'database',
		tags: ['postgresql', 'sql', 'admin', 'database'],
		links: [
			{
				label: 'pgAdmin 4 docs',
				url: 'https://www.pgadmin.org/docs/pgadmin4/latest/',
			},
		],
		availability: 'published',
		instructions: [
			'Open the web address and sign in with the email and password shown on the deployment.',
			'Add a PostgreSQL deployment with its public address, user and password, and set SSL mode to require.',
			'The email and password only seed the first start; change them later inside pgAdmin.',
		],
	},
	licences: [
		{
			id: 'pgadmin',
			subject: 'application',
			name: 'PostgreSQL License',
			spdx: 'PostgreSQL',
			url: 'https://www.pgadmin.org/licence/',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 1 },
		memoryGiB: { minimum: 1, recommended: 2 },
		diskGiB: { minimum: 2, recommended: 2 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'text',
			name: 'email',
			label: 'Sign-in email',
			description:
				'The administrator sign-in name. pgAdmin rejects reserved domains such as .local and .test.',
			mutability: 'immutable',
			minLength: 3,
			maxLength: 254,
			pattern: {
				source: '[^@\\s]+@[^@\\s]+\\.[^@\\s]+',
				message: 'Enter an email address',
			},
			default: 'admin@example.com',
		},
		{
			kind: 'generated',
			name: 'password',
			label: 'Password',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 24,
			reveal: true,
		},
	],
	runtime: {
		env: {
			PGADMIN_DEFAULT_EMAIL: { kind: 'input', input: 'email' },
			PGADMIN_DEFAULT_PASSWORD: { kind: 'input', input: 'password' },
			PGADMIN_DISABLE_POSTFIX: { kind: 'literal', value: 'true' },
			PGADMIN_CONFIG_UPGRADE_CHECK_ENABLED: { kind: 'literal', value: 'False' },
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/var/lib/pgadmin',
			sizeGiB: { minimum: 1, default: 1, maximum: 20 },
			description: 'Saved servers, users, settings and query history.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'pgAdmin',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			policy: { protocol: 'http', visibility: 'public', streaming: true },
		},
	],
	workload: {
		stopSignal: 'SIGTERM',
		stopGracePeriodSeconds: 30,
		restartPolicy: { kind: 'on-failure' },
		readiness: {
			probe: {
				kind: 'http',
				port: WEB_PORT,
				path: '/misc/ping',
				expectStatus: 200,
			},
			startGraceSeconds: 180,
			intervalSeconds: 5,
		},
		autoStop: 'never',
	},
	externalProbe: { kind: 'route-active' },
	outputs: [
		{
			id: 'webUrl',
			label: 'Web address',
			kind: 'url',
			value: { kind: 'exposure', exposure: 'web', field: 'url' },
			copyable: true,
		},
		{
			id: 'email',
			label: 'Sign-in email',
			kind: 'text',
			value: { kind: 'input', input: 'email' },
			copyable: true,
		},
		{
			id: 'password',
			label: 'Password',
			kind: 'credential',
			value: { kind: 'input', input: 'password' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'any' },
});
