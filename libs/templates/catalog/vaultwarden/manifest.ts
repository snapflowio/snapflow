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

export const vaultwarden = defineTemplate({
	id: 'vaultwarden',
	version: {
		app: '1.37.5',
		upstream: 'https://github.com/dani-garcia/vaultwarden/releases/tag/1.37.5',
	},
	image: {
		kind: 'upstream',
		reference:
			'vaultwarden/server:1.37.5@sha256:4fe17f415f90087377d37c755e0ea3cf189dcc6794e49cdd2a9adbb4937d9e1f',
	},
	presentation: {
		name: 'Vaultwarden',
		tagline: 'Bitwarden-compatible password manager server',
		description:
			'Vaultwarden is a lightweight, unofficial server that works with the Bitwarden browser extensions, desktop and mobile apps. It stores your vault, attachments and keys in an embedded SQLite database that is kept and backed up. Vaultwarden is not affiliated with Bitwarden, Inc.',
		category: 'security',
		tags: ['passwords', 'vault', 'security'],
		links: [
			{
				label: 'Vaultwarden wiki',
				url: 'https://github.com/dani-garcia/vaultwarden/wiki',
			},
		],
		availability: 'published',
		monochromeIcon: true,
		instructions: [
			'Open the web address and create your account, then turn off sign-ups so nobody else can register.',
			'Make the web address public so the Bitwarden apps can reach it, and enter it as the self-hosted server URL in each app.',
			'The admin panel is at /admin and takes the admin token shown under credentials.',
		],
	},
	licences: [
		{
			id: 'vaultwarden',
			subject: 'application',
			name: 'GNU AGPL v3.0',
			spdx: 'AGPL-3.0-only',
			url: 'https://github.com/dani-garcia/vaultwarden/blob/main/LICENSE.txt',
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
			description:
				'Lets visitors create accounts. Turn it off after you have created yours.',
			mutability: 'mutable',
			default: true,
		},
		{
			kind: 'generated',
			name: 'adminToken',
			label: 'Admin token',
			mutability: 'immutable',
			alphabet: 'base64url',
			length: 48,
			reveal: true,
		},
	],
	runtime: {
		env: {
			DOMAIN: { kind: 'exposure', exposure: 'web', field: 'url' },
			SIGNUPS_ALLOWED: {
				kind: 'switch',
				input: 'allowSignups',
				whenTrue: 'true',
				whenFalse: 'false',
			},
			ADMIN_TOKEN: { kind: 'input', input: 'adminToken' },
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/data',
			sizeGiB: { minimum: 1, default: 2, maximum: 50 },
			description: 'The vault database, attachments, sends and server keys.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Web vault',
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
				path: '/alive',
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
			id: 'adminToken',
			label: 'Admin token',
			kind: 'credential',
			value: { kind: 'input', input: 'adminToken' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'any' },
});
