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
const CONFIG_DIRECTORY = '/root/.activepieces';
const MAXIMUM_REQUEST_BYTES = 67_108_864;
const ENCRYPTION_KEY_HEX_LENGTH = 32;
const JWT_SECRET_HEX_LENGTH = 64;

export const activepieces = defineTemplate({
	id: 'activepieces',
	version: {
		app: '0.94.0-hotfix.1',
		upstream:
			'https://github.com/activepieces/activepieces/releases/tag/0.94.0-hotfix.1',
	},
	image: {
		kind: 'upstream',
		reference:
			'ghcr.io/activepieces/activepieces:0.94.0-hotfix.1@sha256:a5c27a6de7f3de4ba0192f43a0e6860f83254fb43b2bf5ab83965c44cc97d132',
	},
	presentation: {
		name: 'Activepieces',
		tagline: 'Open-source no-code automation, a Zapier and n8n alternative',
		description:
			'Activepieces builds automations from hundreds of app integrations, webhooks, schedules and AI steps. This template runs the Community Edition as one process with the embedded PGlite database and an in-memory queue, so runs that are in flight during a restart are retried.',
		category: 'automation',
		tags: ['automation', 'workflow', 'no-code', 'webhooks'],
		links: [
			{ label: 'Activepieces docs', url: 'https://www.activepieces.com/docs' },
		],
		availability: 'published',
		instructions: [
			'Open the web address and sign up; the first account becomes the platform administrator.',
			'After claiming the deployment the web address is public, so webhook triggers can reach it.',
		],
	},
	licences: [
		{
			id: 'activepiecesCommunity',
			subject: 'application',
			name: 'MIT License (Community Edition)',
			spdx: 'MIT',
			url: 'https://github.com/activepieces/activepieces/blob/main/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 2 },
		memoryGiB: { minimum: 2, recommended: 4 },
		diskGiB: { minimum: 6, recommended: 6 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'generated',
			name: 'encryptionKey',
			label: 'Encryption key',
			description: 'Encrypts the stored app connections; it never changes.',
			mutability: 'immutable',
			alphabet: 'hex',
			length: ENCRYPTION_KEY_HEX_LENGTH,
			reveal: false,
		},
		{
			kind: 'generated',
			name: 'jwtSecret',
			label: 'Session signing key',
			mutability: 'immutable',
			alphabet: 'hex',
			length: JWT_SECRET_HEX_LENGTH,
			reveal: false,
		},
	],
	runtime: {
		env: {
			AP_DB_TYPE: { kind: 'literal', value: 'PGLITE' },
			AP_REDIS_TYPE: { kind: 'literal', value: 'MEMORY' },
			AP_CONFIG_PATH: { kind: 'literal', value: CONFIG_DIRECTORY },
			AP_ENCRYPTION_KEY: { kind: 'input', input: 'encryptionKey' },
			AP_JWT_SECRET: { kind: 'input', input: 'jwtSecret' },
			AP_FRONTEND_URL: { kind: 'exposure', exposure: 'web', field: 'url' },
			AP_EXECUTION_MODE: { kind: 'literal', value: 'UNSANDBOXED' },
			AP_ENVIRONMENT: { kind: 'literal', value: 'prod' },
			AP_TELEMETRY_ENABLED: { kind: 'literal', value: 'false' },
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: CONFIG_DIRECTORY,
			sizeGiB: { minimum: 1, default: 5, maximum: 100 },
			description: 'The PGlite database with flows, runs and connections.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Activepieces',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			firstRunClaim: true,
			policy: {
				protocol: 'http',
				visibility: 'public',
				maxBodyBytes: MAXIMUM_REQUEST_BYTES,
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
				path: '/api/v1/health',
				expectStatus: 200,
			},
			startGraceSeconds: 600,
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
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'same-major' },
});
