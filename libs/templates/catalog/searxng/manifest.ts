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

export const searxng = defineTemplate({
	id: 'searxng',
	version: {
		app: '2026.12.6-410179429',
		upstream: 'https://github.com/searxng/searxng/commit/410179429',
	},
	image: {
		kind: 'upstream',
		reference:
			'searxng/searxng:2026.12.6-410179429@sha256:649ac027b32c7175cd21f7dfb52d2aac208a4366d8fdb5df9861320b8c377581',
	},
	presentation: {
		name: 'SearXNG',
		tagline: 'Private metasearch engine; no tracking, no ads',
		description:
			'SearXNG sends your query to many search engines at once and merges the results, without tracking or profiling you. It is a private instance: the searches leave from the machine that hosts your deployment, so busy use can make engines ask that address for a captcha.',
		category: 'productivity',
		tags: ['search', 'privacy', 'metasearch'],
		links: [{ label: 'SearXNG docs', url: 'https://docs.searxng.org' }],
		availability: 'published',
		instructions: [
			'Open the web address to search. It stays private to your Snapflow account.',
			'To use it as your browser search engine, add the web address with /search?q=%s.',
			'Engines and defaults are set in /etc/searxng/settings.yml on the config volume.',
		],
	},
	licences: [
		{
			id: 'searxng',
			subject: 'application',
			name: 'GNU Affero General Public License v3.0 or later',
			spdx: 'AGPL-3.0-or-later',
			url: 'https://github.com/searxng/searxng/blob/master/LICENSE',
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
	runtime: {
		env: {
			SEARXNG_BASE_URL: { kind: 'exposure', exposure: 'web', field: 'url' },
		},
	},
	volumes: [
		{
			name: 'config',
			mountPath: '/etc/searxng',
			sizeGiB: { minimum: 1, default: 1, maximum: 5 },
			description:
				'settings.yml with the secret key created on first start, and your engine choices.',
			backup: true,
		},
		{
			name: 'cache',
			mountPath: '/var/cache/searxng',
			sizeGiB: { minimum: 1, default: 1, maximum: 5 },
			description:
				'The result and favicon cache. It is rebuilt when lost, so it is not backed up.',
			backup: false,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'SearXNG',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			policy: { protocol: 'http', visibility: 'protected' },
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
	upgrade: { dataCompatibility: 'any' },
});
