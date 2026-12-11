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
const MAXIMUM_UPLOAD_BYTES = 1_073_741_824;
const TRANSFER_TIMEOUT_SECONDS = 600;

export const nextcloud = defineTemplate({
	id: 'nextcloud',
	version: {
		app: '35.0.4',
		upstream: 'https://github.com/nextcloud/server/releases/tag/v35.0.4',
	},
	image: {
		kind: 'upstream',
		reference:
			'nextcloud:35.0.4-apache@sha256:44580008a8e335bcaff0d0c4342e011389576b84c8593d01c1f335c158520447',
	},
	presentation: {
		name: 'Nextcloud',
		tagline: 'Your own cloud for files, calendars, contacts and office apps',
		description:
			'Nextcloud keeps your files, calendars and contacts on your own sandbox and syncs them to the desktop and mobile apps. This template installs it automatically with an embedded SQLite database, which suits personal use and small teams. Code, apps, settings and files live on one volume that is backed up.',
		category: 'storage',
		tags: ['files', 'sync', 'calendar', 'contacts'],
		links: [
			{
				label: 'Nextcloud admin manual',
				url: 'https://docs.nextcloud.com/server/latest/admin_manual/',
			},
		],
		availability: 'published',
		instructions: [
			'Open the web address and sign in with the administrator name and password shown on the deployment.',
			'Connect the desktop and mobile apps with the same web address.',
			'SQLite is meant for a few users; for larger teams move to an external database with occ db:convert-type.',
			'Nextcloud upgrades one major version at a time, so update the deployment to each major in turn.',
		],
	},
	licences: [
		{
			id: 'nextcloud',
			subject: 'application',
			name: 'GNU AGPL v3.0 or later',
			spdx: 'AGPL-3.0-or-later',
			url: 'https://github.com/nextcloud/server/blob/master/COPYING',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 2, recommended: 2 },
		memoryGiB: { minimum: 2, recommended: 4 },
		diskGiB: { minimum: 4, recommended: 4 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'text',
			name: 'adminUser',
			label: 'Administrator name',
			mutability: 'immutable',
			minLength: 1,
			maxLength: 64,
			pattern: {
				source: '[A-Za-z0-9._@-]+',
				message: 'Use letters, digits and . _ @ -',
			},
			default: 'admin',
		},
		{
			kind: 'generated',
			name: 'adminPassword',
			label: 'Administrator password',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 32,
			reveal: true,
		},
	],
	runtime: {
		env: {
			SQLITE_DATABASE: { kind: 'literal', value: 'nextcloud' },
			NEXTCLOUD_ADMIN_USER: { kind: 'input', input: 'adminUser' },
			NEXTCLOUD_ADMIN_PASSWORD: { kind: 'input', input: 'adminPassword' },
			NEXTCLOUD_TRUSTED_DOMAINS: {
				kind: 'exposure',
				exposure: 'web',
				field: 'publicHost',
			},
			OVERWRITEPROTOCOL: { kind: 'literal', value: 'https' },
			OVERWRITECLIURL: { kind: 'exposure', exposure: 'web', field: 'url' },
			PHP_MEMORY_LIMIT: {
				kind: 'memory',
				fraction: 0.25,
				unit: 'MiB',
				suffix: 'M',
			},
		},
	},
	volumes: [
		{
			name: 'html',
			mountPath: '/var/www/html',
			sizeGiB: { minimum: 5, default: 20, maximum: 2048 },
			description:
				'The Nextcloud installation: code, apps, configuration, the SQLite database and all user files.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Nextcloud',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			policy: {
				protocol: 'http',
				visibility: 'public',
				maxBodyBytes: MAXIMUM_UPLOAD_BYTES,
				readTimeoutSeconds: TRANSFER_TIMEOUT_SECONDS,
				sendTimeoutSeconds: TRANSFER_TIMEOUT_SECONDS,
				streaming: true,
			},
		},
	],
	workload: {
		stopSignal: 'SIGWINCH',
		stopGracePeriodSeconds: 30,
		restartPolicy: { kind: 'on-failure' },
		readiness: {
			probe: {
				kind: 'http',
				port: WEB_PORT,
				path: '/status.php',
				expectStatus: 200,
			},
			startGraceSeconds: 900,
			intervalSeconds: 10,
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
			id: 'adminUser',
			label: 'Administrator',
			kind: 'text',
			value: { kind: 'input', input: 'adminUser' },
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
