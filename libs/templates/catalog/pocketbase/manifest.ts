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

const WEB_PORT = 8090;
const MAXIMUM_UPLOAD_BYTES = 268_435_456;

export const pocketbase = defineTemplate({
	id: 'pocketbase',
	version: {
		app: '0.43.1',
		upstream: 'https://ganigeorgiev.com/pocketbase/pocketbase',
	},
	image: { kind: 'build' },
	presentation: {
		name: 'PocketBase',
		tagline:
			'Open-source backend in one file: database, auth, files and realtime',
		description:
			'PocketBase is a backend in a single binary: an embedded SQLite database with realtime subscriptions, user authentication, file storage and an admin dashboard, all behind a REST API. Extend it with JavaScript hooks and migrations on the data volume. The superuser shown on the deployment is created, or reset to that password, on every start.',
		category: 'developer',
		tags: ['backend', 'database', 'realtime'],
		links: [{ label: 'PocketBase docs', url: 'https://pocketbase.io/docs/' }],
		availability: 'published',
		monochromeIcon: true,
		instructions: [
			'Open the web address with /_/ appended and sign in with the superuser email and password shown on the deployment.',
			'JavaScript hooks and migrations go into pb_hooks and pb_migrations on the data volume.',
			'PocketBase is not 1.0 yet; read the changelog before updating, because minor versions can break the API.',
		],
	},
	licences: [
		{
			id: 'pocketbase',
			subject: 'application',
			name: 'MIT License',
			spdx: 'MIT',
			url: 'https://github.com/pocketbase/pocketbase/blob/master/LICENSE.md',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 1 },
		memoryGiB: { minimum: 1, recommended: 1 },
		diskGiB: { minimum: 1, recommended: 1 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'text',
			name: 'adminEmail',
			label: 'Superuser email',
			description: 'You sign in to the dashboard with this address.',
			mutability: 'immutable',
			minLength: 3,
			maxLength: 254,
			pattern: {
				source: '[^@\\s]+@[^@\\s]+\\.[^@\\s]+',
				message: 'Use an email address',
			},
			default: 'admin@example.com',
		},
		{
			kind: 'generated',
			name: 'adminPassword',
			label: 'Superuser password',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 24,
			reveal: true,
		},
	],
	runtime: {
		env: {
			POCKETBASE_ADMIN_EMAIL: { kind: 'input', input: 'adminEmail' },
			POCKETBASE_ADMIN_PASSWORD: { kind: 'input', input: 'adminPassword' },
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/pb/data',
			sizeGiB: { minimum: 1, default: 5, maximum: 500 },
			description:
				'The database, uploaded files, JavaScript hooks, migrations and public files.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'PocketBase',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			policy: {
				protocol: 'http',
				visibility: 'public',
				maxBodyBytes: MAXIMUM_UPLOAD_BYTES,
				streaming: true,
			},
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
				path: '/api/health',
				expectStatus: 200,
			},
			startGraceSeconds: 120,
			intervalSeconds: 5,
		},
		autoStop: 'never',
	},
	externalProbe: {
		kind: 'http',
		exposure: 'web',
		path: '/api/health',
		expectStatus: 200,
	},
	outputs: [
		{
			id: 'webUrl',
			label: 'API address',
			kind: 'url',
			value: { kind: 'exposure', exposure: 'web', field: 'url' },
			copyable: true,
		},
		{
			id: 'adminEmail',
			label: 'Superuser email',
			kind: 'text',
			value: { kind: 'input', input: 'adminEmail' },
			copyable: true,
		},
		{
			id: 'adminPassword',
			label: 'Superuser password',
			kind: 'credential',
			value: { kind: 'input', input: 'adminPassword' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'none' },
});
