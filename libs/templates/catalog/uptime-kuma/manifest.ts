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

const WEB_PORT = 3001;

export const uptimeKuma = defineTemplate({
	id: 'uptime-kuma',
	version: {
		app: '2.5.13',
		upstream: 'https://github.com/louislam/uptime-kuma/releases/tag/2.5.13',
	},
	image: {
		kind: 'upstream',
		reference:
			'louislam/uptime-kuma:2.5.13@sha256:d4cc60d8f4f2b103425ae4206ddbb2f2cc8f01b3280c7b9f9b4f1a5dc9eb279e',
	},
	presentation: {
		name: 'Uptime Kuma',
		tagline: 'Self-hosted uptime monitoring and status pages',
		description:
			'Uptime Kuma watches your websites, APIs and servers over HTTP, TCP, DNS, ping and more, alerts you through dozens of notification services and publishes status pages.',
		category: 'monitoring',
		tags: ['uptime', 'monitoring', 'status-page'],
		links: [
			{
				label: 'Uptime Kuma wiki',
				url: 'https://github.com/louislam/uptime-kuma/wiki',
			},
		],
		availability: 'published',
		instructions: [
			'Open the web address, pick the embedded SQLite or MariaDB database and create the administrator account.',
			'After that you can make the web address public so visitors can see your status pages.',
		],
	},
	licences: [
		{
			id: 'uptimeKuma',
			subject: 'application',
			name: 'MIT License',
			spdx: 'MIT',
			url: 'https://github.com/louislam/uptime-kuma/blob/master/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 1 },
		memoryGiB: { minimum: 1, recommended: 2 },
		diskGiB: { minimum: 5, recommended: 5 },
		gpu: 'none',
	},
	inputs: [],
	runtime: { env: {} },
	volumes: [
		{
			name: 'data',
			mountPath: '/app/data',
			sizeGiB: { minimum: 1, default: 2, maximum: 50 },
			description: 'The database, settings and uploaded images.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Dashboard',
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
				path: '/api/entry-page',
				expectStatus: 200,
			},
			startGraceSeconds: 300,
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
