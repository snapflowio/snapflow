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

const WEB_PORT = 3000;
const SSH_PORT = 22;
const SSH_CONNECTIONS_PER_SOURCE = 20;

export const forgejo = defineTemplate({
	id: 'forgejo',
	version: {
		app: '17.0.3',
		upstream: 'https://codeberg.org/forgejo/forgejo/releases/tag/v17.0.3',
	},
	image: {
		kind: 'upstream',
		reference:
			'codeberg.org/forgejo/forgejo:17.0.3@sha256:7bf5cf75fd7041545a81f44581a2cc4683d8ecd71e9600c95cdc9294185306b8',
	},
	presentation: {
		name: 'Forgejo',
		tagline: 'Lightweight self-hosted Git forge with issues, PRs and packages',
		description:
			'Forgejo hosts Git repositories with issues, pull requests, wikis, releases and a package registry, over HTTPS and SSH. Repositories, settings and the embedded SQLite database are kept and backed up. Forgejo Actions runners are not included.',
		category: 'developer',
		tags: ['git', 'forge', 'code-review'],
		links: [{ label: 'Forgejo docs', url: 'https://forgejo.org/docs/latest/' }],
		availability: 'published',
		instructions: [
			'Open the web address and finish the installation page; keep the database and URL settings it shows, and create the administrator account there.',
			'Clone over SSH with the SSH address shown on the deployment after adding your key in Settings, SSH keys.',
			'Make the web address public once the administrator account exists.',
		],
	},
	licences: [
		{
			id: 'forgejo',
			subject: 'application',
			name: 'GNU GPL v3.0 or later',
			spdx: 'GPL-3.0-or-later',
			url: 'https://codeberg.org/forgejo/forgejo/src/branch/forgejo/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 2 },
		memoryGiB: { minimum: 1, recommended: 2 },
		diskGiB: { minimum: 3, recommended: 3 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'boolean',
			name: 'openRegistration',
			label: 'Open registration',
			description: 'Lets visitors create their own accounts.',
			mutability: 'mutable',
			default: false,
		},
		{
			kind: 'boolean',
			name: 'sshAccess',
			label: 'SSH access',
			description: 'Publish Git over SSH on a public address.',
			mutability: 'mutable',
			default: true,
		},
	],
	runtime: {
		env: {
			FORGEJO__server__ROOT_URL: {
				kind: 'exposure',
				exposure: 'web',
				field: 'url',
			},
			FORGEJO__server__DOMAIN: {
				kind: 'exposure',
				exposure: 'web',
				field: 'publicHost',
			},
			FORGEJO__server__SSH_DOMAIN: {
				kind: 'exposure',
				exposure: 'ssh',
				field: 'publicHost',
			},
			FORGEJO__server__SSH_PORT: {
				kind: 'exposure',
				exposure: 'ssh',
				field: 'publicPort',
			},
			FORGEJO__database__DB_TYPE: { kind: 'literal', value: 'sqlite3' },
			FORGEJO__service__DISABLE_REGISTRATION: {
				kind: 'switch',
				input: 'openRegistration',
				whenTrue: 'false',
				whenFalse: 'true',
			},
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/data',
			sizeGiB: { minimum: 2, default: 10, maximum: 500 },
			description:
				'Repositories, LFS objects, packages, the SQLite database and app.ini.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Web',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			firstRunClaim: true,
			policy: { protocol: 'http', visibility: 'protected', streaming: true },
		},
		{
			name: 'ssh',
			label: 'Git over SSH',
			port: SSH_PORT,
			publish: { input: 'sshAccess' },
			reservePort: true,
			policy: {
				protocol: 'tcp',
				connectionsPerSource: SSH_CONNECTIONS_PER_SOURCE,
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
				path: '/api/healthz',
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
		{
			id: 'sshAddress',
			label: 'SSH address',
			kind: 'address',
			value: {
				kind: 'concat',
				parts: [
					{ kind: 'exposure', exposure: 'ssh', field: 'publicHost' },
					{ kind: 'literal', value: ':' },
					{ kind: 'exposure', exposure: 'ssh', field: 'publicPort' },
				],
			},
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'same-major' },
});
