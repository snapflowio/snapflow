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

export const codeServer = defineTemplate({
	id: 'code-server',
	version: {
		app: '4.150.0',
		upstream: 'https://github.com/coder/code-server/releases/tag/v4.150.0',
	},
	image: {
		kind: 'upstream',
		reference:
			'codercom/code-server:4.150.0@sha256:7d9dc40e24bc3629179e3faf6902b3878b2947897e1c0ffa57e4f9b4fe201ceb',
	},
	presentation: {
		name: 'code-server',
		tagline: 'VS Code in the browser, on your own sandbox',
		description:
			'code-server runs the open-source VS Code editor on your sandbox and serves it to your browser. The home folder, with your projects, settings and extensions, is kept and backed up.',
		category: 'developer',
		tags: ['ide', 'editor', 'vscode'],
		links: [
			{
				label: 'code-server docs',
				url: 'https://coder.com/docs/code-server',
			},
		],
		availability: 'published',
		monochromeIcon: true,
		instructions: [
			'Open the web address and sign in with the password shown under credentials.',
			'Keep projects in the home folder; files elsewhere are lost when the deployment is updated.',
		],
	},
	licences: [
		{
			id: 'codeServer',
			subject: 'application',
			name: 'MIT License',
			spdx: 'MIT',
			url: 'https://github.com/coder/code-server/blob/main/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 2, recommended: 4 },
		memoryGiB: { minimum: 4, recommended: 8 },
		diskGiB: { minimum: 5, recommended: 10 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'generated',
			name: 'password',
			label: 'Password',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 24,
			reveal: true,
		},
	],
	runtime: {
		env: {
			PASSWORD: { kind: 'input', input: 'password' },
		},
	},
	volumes: [
		{
			name: 'home',
			mountPath: '/home/coder',
			sizeGiB: { minimum: 1, default: 20, maximum: 500 },
			description: 'The home folder: projects, settings and extensions.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Editor',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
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
		{
			id: 'password',
			label: 'Password',
			kind: 'credential',
			value: { kind: 'input', input: 'password' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'any' },
});
