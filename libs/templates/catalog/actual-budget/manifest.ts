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

const WEB_PORT = 5006;

export const actualBudget = defineTemplate({
	id: 'actual-budget',
	version: {
		app: '26.12.0',
		upstream: 'https://github.com/actualbudget/actual/releases/tag/v26.12.0',
	},
	image: {
		kind: 'upstream',
		reference:
			'actualbudget/actual-server:26.12.0@sha256:8d54b6672b0f006b24280899baa16feb84f68b4e79b14040aaaed4227ebe3316',
	},
	presentation: {
		name: 'Actual Budget',
		tagline: 'Local-first personal finance and envelope budgeting',
		description:
			'Actual Budget is a fast, privacy-focused envelope budgeting app. The server syncs your budget files between devices and can link bank accounts through GoCardless or SimpleFIN. Budget files and server settings are kept and backed up.',
		category: 'productivity',
		tags: ['budget', 'finance', 'money'],
		links: [
			{ label: 'Actual Budget docs', url: 'https://actualbudget.org/docs/' },
		],
		availability: 'published',
		monochromeIcon: true,
		instructions: [
			'Open the web address and set the server password; it protects every budget on this server.',
			'After that you can make the web address public to sync from your other devices.',
		],
	},
	licences: [
		{
			id: 'actualBudget',
			subject: 'application',
			name: 'MIT License',
			spdx: 'MIT',
			url: 'https://github.com/actualbudget/actual/blob/master/LICENSE.txt',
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
			mountPath: '/data',
			sizeGiB: { minimum: 1, default: 2, maximum: 20 },
			description: 'Budget files, the server account and its settings.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Actual Budget',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			firstRunClaim: true,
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
				path: '/health',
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
