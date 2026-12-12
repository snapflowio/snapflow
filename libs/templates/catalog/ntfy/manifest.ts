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
const SUBSCRIPTION_TIMEOUT_SECONDS = 3600;
const MAX_ATTACHMENT_BYTES = 16_777_216;
const ADMIN_USER = 'admin';
const DATA_DIRECTORY = '/var/lib/ntfy';

const ADMIN_HOOK_TIMEOUT_SECONDS = 60;
const CREATE_ADMIN_SCRIPT = `until [ -f "$NTFY_AUTH_FILE" ]; do sleep 1; done; ntfy user add --ignore-exists --role=admin ${ADMIN_USER}`;

export const ntfy = defineTemplate({
	id: 'ntfy',
	version: {
		app: '2.38.4',
		upstream: 'https://github.com/binwiederhier/ntfy/releases/tag/v2.38.4',
	},
	image: {
		kind: 'upstream',
		reference:
			'binwiederhier/ntfy:v2.38.4@sha256:921f9adcb8687d2e72904519b572f7dafdcba51fc37984d0df5466c88ec15559',
	},
	presentation: {
		name: 'ntfy',
		tagline: 'Push notifications to your phone from any script via HTTP',
		description:
			'ntfy sends push notifications to the ntfy phone apps, browsers and scripts with a plain HTTP PUT or POST. Access is denied by default; an admin account is created for you. Users, cached messages and attachments are kept and backed up.',
		category: 'automation',
		tags: ['notifications', 'push', 'pubsub'],
		links: [{ label: 'ntfy docs', url: 'https://docs.ntfy.sh' }],
		availability: 'published',
		instructions: [
			'Sign in to the web app as admin with the password shown under credentials, and add the server to the ntfy phone app with the same login.',
			'Publish by sending a POST to the web address plus a topic name, signed in as admin or with an access token created in the web app.',
		],
	},
	licences: [
		{
			id: 'ntfy',
			subject: 'application',
			name: 'Apache License 2.0 or GNU GPL v2.0',
			spdx: 'Apache-2.0 OR GPL-2.0-only',
			url: 'https://github.com/binwiederhier/ntfy/blob/main/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 1 },
		memoryGiB: { minimum: 1, recommended: 1 },
		diskGiB: { minimum: 2, recommended: 2 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'boolean',
			name: 'allowSignups',
			label: 'Allow sign-ups',
			description: 'Lets visitors create their own accounts in the web app.',
			mutability: 'mutable',
			default: false,
		},
		{
			kind: 'generated',
			name: 'adminPassword',
			label: 'Admin password',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 24,
			reveal: true,
		},
	],
	runtime: {
		env: {
			NTFY_BASE_URL: { kind: 'exposure', exposure: 'web', field: 'url' },
			NTFY_BEHIND_PROXY: { kind: 'literal', value: 'true' },
			NTFY_AUTH_FILE: {
				kind: 'literal',
				value: `${DATA_DIRECTORY}/auth.db`,
			},
			NTFY_CACHE_FILE: {
				kind: 'literal',
				value: `${DATA_DIRECTORY}/cache.db`,
			},
			NTFY_ATTACHMENT_CACHE_DIR: {
				kind: 'literal',
				value: `${DATA_DIRECTORY}/attachments`,
			},
			NTFY_AUTH_DEFAULT_ACCESS: { kind: 'literal', value: 'deny-all' },
			NTFY_ENABLE_LOGIN: { kind: 'literal', value: 'true' },
			NTFY_ENABLE_SIGNUP: {
				kind: 'switch',
				input: 'allowSignups',
				whenTrue: 'true',
				whenFalse: 'false',
			},
			NTFY_UPSTREAM_BASE_URL: { kind: 'literal', value: 'https://ntfy.sh' },
			NTFY_PASSWORD: { kind: 'input', input: 'adminPassword' },
		},
		command: [
			{ kind: 'literal', value: 'ntfy' },
			{ kind: 'literal', value: 'serve' },
		],
	},
	volumes: [
		{
			name: 'data',
			mountPath: DATA_DIRECTORY,
			sizeGiB: { minimum: 1, default: 2, maximum: 50 },
			description: 'Users and access rules, the message cache and attachments.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'ntfy',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			policy: {
				protocol: 'http',
				visibility: 'public',
				streaming: true,
				readTimeoutSeconds: SUBSCRIPTION_TIMEOUT_SECONDS,
				maxBodyBytes: MAX_ATTACHMENT_BYTES,
			},
		},
	],
	workload: {
		stopSignal: 'SIGTERM',
		stopGracePeriodSeconds: 30,
		restartPolicy: { kind: 'on-failure' },
		postStart: {
			action: { kind: 'exec', command: ['sh', '-c', CREATE_ADMIN_SCRIPT] },
			timeoutSeconds: ADMIN_HOOK_TIMEOUT_SECONDS,
		},
		readiness: {
			probe: {
				kind: 'http',
				port: WEB_PORT,
				path: '/v1/health',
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
		path: '/v1/health',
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
			label: 'Admin user',
			kind: 'text',
			value: { kind: 'literal', value: ADMIN_USER },
			copyable: true,
		},
		{
			id: 'adminPassword',
			label: 'Admin password',
			kind: 'credential',
			value: { kind: 'input', input: 'adminPassword' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'any' },
});
