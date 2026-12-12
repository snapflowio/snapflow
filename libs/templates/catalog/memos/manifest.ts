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

const WEB_PORT = 5230;

export const memos = defineTemplate({
	id: 'memos',
	version: {
		app: '26.11.3',
		upstream: 'https://github.com/usememos/memos/releases/tag/26.11.3',
	},
	image: {
		kind: 'upstream',
		reference:
			'neosmemo/memos:26.11.3@sha256:544d36b5f2a0747addb16e320bd601fddf626e29d71ddcbd371c3443c2636274',
	},
	presentation: {
		name: 'Memos',
		tagline: 'Lightweight self-hosted notes and microblog',
		description:
			'Memos is a quick-capture notebook with Markdown, tags, attachments and an optional public timeline. Notes, attachments and the embedded SQLite database are kept and backed up.',
		category: 'productivity',
		tags: ['notes', 'markdown', 'microblog'],
		links: [{ label: 'Memos docs', url: 'https://usememos.com/docs' }],
		availability: 'published',
		monochromeIcon: true,
		instructions: [
			'Open the web address and sign up; the first account becomes the administrator.',
			'After that you can make the web address public to share memos.',
		],
	},
	licences: [
		{
			id: 'memos',
			subject: 'application',
			name: 'MIT License',
			spdx: 'MIT',
			url: 'https://github.com/usememos/memos/blob/main/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 1 },
		memoryGiB: { minimum: 1, recommended: 1 },
		diskGiB: { minimum: 2, recommended: 2 },
		gpu: 'none',
	},
	inputs: [],
	runtime: { env: {} },
	volumes: [
		{
			name: 'data',
			mountPath: '/var/opt/memos',
			sizeGiB: { minimum: 1, default: 2, maximum: 50 },
			description: 'The SQLite database and uploaded attachments.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Memos',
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
				path: '/healthz',
				expectStatus: 200,
			},
			startGraceSeconds: 120,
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
