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

const WEB_PORT = 5000;

export const changedetection = defineTemplate({
	id: 'changedetection',
	version: {
		app: '0.71.2',
		upstream:
			'https://github.com/dgtlmoon/changedetection.io/releases/tag/0.71.2',
	},
	image: {
		kind: 'upstream',
		reference:
			'ghcr.io/dgtlmoon/changedetection.io:0.71.2@sha256:23357234e071a2a436d5e52d2b38687d29bedb724cc2376e36ab3777e524db67',
	},
	presentation: {
		name: 'changedetection.io',
		tagline: 'Watch websites for changes and get alerts',
		description:
			'changedetection.io checks web pages on a schedule and alerts you through email, Discord, Slack, ntfy and many more services when they change, with filters for prices, restocks and page sections. This template uses the plain HTTP fetcher, so pages that need JavaScript to render are not supported.',
		category: 'monitoring',
		tags: ['website-monitoring', 'alerts', 'scraping'],
		links: [
			{
				label: 'changedetection.io wiki',
				url: 'https://github.com/dgtlmoon/changedetection.io/wiki',
			},
		],
		availability: 'published',
		instructions: [
			'Open the web address and set a password under Settings before making it public.',
			'Keep check intervals at 5 minutes or longer; frequent checks count toward the egress limits.',
		],
	},
	licences: [
		{
			id: 'changedetection',
			subject: 'application',
			name: 'Apache License 2.0',
			spdx: 'Apache-2.0',
			url: 'https://github.com/dgtlmoon/changedetection.io/blob/master/LICENSE',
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
			BASE_URL: { kind: 'exposure', exposure: 'web', field: 'url' },
		},
	},
	volumes: [
		{
			name: 'datastore',
			mountPath: '/datastore',
			sizeGiB: { minimum: 1, default: 2, maximum: 50 },
			description: 'Watches, settings, snapshots and change history.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'changedetection.io',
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
			probe: { kind: 'tcp', port: WEB_PORT },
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
