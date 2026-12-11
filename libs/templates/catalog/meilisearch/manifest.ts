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

const WEB_PORT = 7700;
const MAX_PAYLOAD_BYTES = 104_857_600;

export const meilisearch = defineTemplate({
	id: 'meilisearch',
	version: {
		app: '1.60.1',
		upstream: 'https://github.com/meilisearch/meilisearch/releases/tag/v1.60.1',
	},
	image: {
		kind: 'upstream',
		reference:
			'getmeili/meilisearch:v1.60.1@sha256:886ac790377daf1aa13a837c59591bd763c3d4917c22e098fa86d684dfdba9e3',
	},
	presentation: {
		name: 'Meilisearch',
		tagline: 'Instant typo-tolerant search API',
		description:
			'Meilisearch Community Edition indexes your documents and answers typo-tolerant, filtered and faceted searches in milliseconds through a REST API. Every request needs a key derived from the generated master key. Indexes are kept and backed up, and minor upgrades migrate them in place.',
		category: 'database',
		tags: ['search', 'full-text', 'api'],
		links: [
			{
				label: 'Meilisearch docs',
				url: 'https://www.meilisearch.com/docs',
			},
		],
		availability: 'published',
		instructions: [
			'Use the master key shown under credentials only to manage API keys; give applications a search or admin key from GET /keys.',
		],
	},
	licences: [
		{
			id: 'meilisearch',
			subject: 'application',
			name: 'MIT License (Community Edition)',
			spdx: 'MIT',
			url: 'https://github.com/meilisearch/meilisearch/blob/main/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 2 },
		memoryGiB: { minimum: 1, recommended: 4 },
		diskGiB: { minimum: 2, recommended: 2 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'generated',
			name: 'masterKey',
			label: 'Master key',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 32,
			reveal: true,
		},
	],
	runtime: {
		env: {
			MEILI_MASTER_KEY: { kind: 'input', input: 'masterKey' },
			MEILI_ENV: { kind: 'literal', value: 'production' },
			MEILI_NO_ANALYTICS: { kind: 'literal', value: 'true' },
			MEILI_UPGRADE_DB: { kind: 'literal', value: 'true' },
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/meili_data',
			sizeGiB: { minimum: 1, default: 10, maximum: 1024 },
			description: 'Indexes, tasks, dumps and snapshots.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Search API',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			policy: {
				protocol: 'http',
				visibility: 'public',
				maxBodyBytes: MAX_PAYLOAD_BYTES,
			},
		},
	],
	workload: {
		stopSignal: 'SIGTERM',
		stopGracePeriodSeconds: 60,
		restartPolicy: { kind: 'on-failure' },
		readiness: {
			probe: {
				kind: 'http',
				port: WEB_PORT,
				path: '/health',
				expectStatus: 200,
			},
			startGraceSeconds: 600,
			intervalSeconds: 5,
		},
		autoStop: 'never',
	},
	externalProbe: {
		kind: 'http',
		exposure: 'web',
		path: '/health',
		expectStatus: 200,
	},
	outputs: [
		{
			id: 'apiUrl',
			label: 'API address',
			kind: 'url',
			value: { kind: 'exposure', exposure: 'web', field: 'url' },
			copyable: true,
		},
		{
			id: 'masterKey',
			label: 'Master key',
			kind: 'credential',
			value: { kind: 'input', input: 'masterKey' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'same-major' },
});
