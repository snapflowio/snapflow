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

const DATABASE_PORT = 6379;
const ENTRYPOINT = 'snapflow-valkey-entrypoint';
const MAXMEMORY_FRACTION = 0.75;

export const valkey = defineTemplate({
	id: 'valkey',
	version: {
		app: '9.2.2',
		upstream: 'https://github.com/valkey-io/valkey/releases/tag/9.2.2',
	},
	image: { kind: 'build' },
	presentation: {
		name: 'Valkey',
		tagline:
			'Redis-compatible in-memory store with TLS and a generated password',
		description:
			'Valkey is an open-source, Redis-compatible key-value store for caches, queues, sessions and pub/sub. Connections must use TLS and the generated password; a self-signed certificate is created on first start. Data is persisted with an append-only file on a backed-up volume.',
		category: 'database',
		tags: ['valkey', 'key-value', 'cache', 'database'],
		links: [{ label: 'Valkey docs', url: 'https://valkey.io/docs/' }],
		availability: 'published',
		instructions: [
			'Connect with the address and password shown on the deployment, with TLS turned on (rediss://).',
			'The certificate is self-signed, so clients must skip verification or trust the certificate in /data/tls.',
			'Public access is off by default; turn it on to reach Valkey from outside Snapflow.',
		],
	},
	licences: [
		{
			id: 'valkey',
			subject: 'application',
			name: 'BSD 3-Clause License',
			spdx: 'BSD-3-Clause',
			url: 'https://github.com/valkey-io/valkey/blob/unstable/COPYING',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 1 },
		memoryGiB: { minimum: 1, recommended: 2 },
		diskGiB: { minimum: 2, recommended: 2 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'generated',
			name: 'password',
			label: 'Password',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 32,
			reveal: true,
		},
		{
			kind: 'boolean',
			name: 'publicAccess',
			label: 'Public access',
			description:
				'Publish Valkey on a public address. Connections still need TLS and the password.',
			mutability: 'mutable',
			default: false,
		},
	],
	runtime: {
		env: {
			VALKEY_PASSWORD: { kind: 'input', input: 'password' },
		},
		command: [
			{ kind: 'literal', value: ENTRYPOINT },
			{
				kind: 'memory',
				fraction: MAXMEMORY_FRACTION,
				unit: 'MiB',
				suffix: 'mb',
			},
		],
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/data',
			sizeGiB: { minimum: 1, default: 2, maximum: 100 },
			description: 'The append-only file, snapshots and the TLS certificate.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'db',
			label: 'Valkey',
			port: DATABASE_PORT,
			publish: { input: 'publicAccess' },
			primary: true,
			reservePort: true,
			policy: { protocol: 'tcp' },
		},
	],
	workload: {
		stopSignal: 'SIGTERM',
		stopGracePeriodSeconds: 60,
		restartPolicy: { kind: 'on-failure' },
		readiness: {
			probe: {
				kind: 'exec',
				command: [
					'sh',
					'-c',
					`VALKEYCLI_AUTH="$VALKEY_PASSWORD" valkey-cli --tls --insecure -p ${DATABASE_PORT} ping | grep -q PONG`,
				],
			},
			startGraceSeconds: 300,
			intervalSeconds: 5,
		},
		autoStop: 'never',
	},
	externalProbe: { kind: 'tcp-connect', exposure: 'db' },
	outputs: [
		{
			id: 'address',
			label: 'Address',
			kind: 'address',
			value: {
				kind: 'concat',
				parts: [
					{ kind: 'exposure', exposure: 'db', field: 'publicHost' },
					{ kind: 'literal', value: ':' },
					{ kind: 'exposure', exposure: 'db', field: 'publicPort' },
				],
			},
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
	upgrade: { dataCompatibility: 'same-major' },
});
