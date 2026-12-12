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

const WEB_PORT = 8080;

export const trilium = defineTemplate({
	id: 'trilium',
	version: {
		app: '0.108.0',
		upstream: 'https://github.com/TriliumNext/Trilium/releases/tag/v0.108.0',
	},
	image: {
		kind: 'upstream',
		reference:
			'ghcr.io/triliumnext/trilium:v0.108.0@sha256:2d4031c311d6395efddd29a006f2c4fab6b785aea35773ad0357d74c5fe90c43',
	},
	presentation: {
		name: 'Trilium Notes',
		tagline: 'Hierarchical personal knowledge base with sync',
		description:
			'Trilium Notes organises notes in a deep tree with rich text, code, canvas and mind maps, scripting and encrypted notes. The server is also the sync target for the Trilium desktop app. Notes are kept in an SQLite database on a backed-up volume.',
		category: 'productivity',
		tags: ['notes', 'knowledge-base', 'wiki'],
		links: [{ label: 'Trilium docs', url: 'https://docs.triliumnotes.org' }],
		availability: 'published',
		instructions: [
			'Open the web address and set the password on the first visit.',
			'After that you can make the web address public so the desktop app can sync with it.',
			'Desktop apps must run the same Trilium version as the server to sync.',
		],
	},
	licences: [
		{
			id: 'trilium',
			subject: 'application',
			name: 'GNU AGPL v3.0',
			spdx: 'AGPL-3.0-only',
			url: 'https://github.com/TriliumNext/Trilium/blob/main/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 1 },
		memoryGiB: { minimum: 1, recommended: 2 },
		diskGiB: { minimum: 2, recommended: 2 },
		gpu: 'none',
	},
	inputs: [],
	runtime: { env: {} },
	volumes: [
		{
			name: 'data',
			mountPath: '/home/node/trilium-data',
			sizeGiB: { minimum: 1, default: 2, maximum: 50 },
			description: 'The notes database, attachments, settings and backups.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Trilium',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			firstRunClaim: true,
			policy: { protocol: 'http', visibility: 'protected', streaming: true },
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
				path: '/api/health-check',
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
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'same-major' },
});
