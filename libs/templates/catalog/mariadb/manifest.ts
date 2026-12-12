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

const DATABASE_PORT = 3306;
const IDENTIFIER_MAX_LENGTH = 64;

const IDENTIFIER_PATTERN = {
	source: '[a-z_][a-z0-9_]*',
	message:
		'Use lowercase letters, digits and underscores, starting with a letter or underscore',
};

export const mariadb = defineTemplate({
	id: 'mariadb',
	version: {
		app: '12.3.4',
		upstream:
			'https://mariadb.com/docs/release-notes/community-server/12.3/12.3.4',
	},
	image: {
		kind: 'upstream',
		reference:
			'mariadb:12.3.4@sha256:627879448e584e4483ca080e2278c504e222324a745185b4e313a4e9a5ae3bba',
	},
	presentation: {
		name: 'MariaDB 12.3 LTS',
		tagline: 'A MariaDB 12.3 LTS database with TLS and generated credentials',
		description:
			'MariaDB Community Server 12.3 LTS from the official image. Network connections must use TLS; a self-signed certificate is created on start. The data folder is kept and backed up. Other release series are separate templates.',
		category: 'database',
		tags: ['mariadb', 'mysql', 'sql', 'database'],
		links: [
			{
				label: 'MariaDB docs',
				url: 'https://mariadb.com/docs/server',
			},
		],
		availability: 'published',
		monochromeIcon: true,
		instructions: [
			'Connect with the address, database, user and password shown on the deployment, with TLS required (MySQL clients: ssl-mode=REQUIRED).',
			'MariaDB 11.4 and later clients verify the self-signed certificate through the password, so no CA file is needed.',
			'Turn off public access to keep the database off the internet.',
		],
	},
	licences: [
		{
			id: 'mariadb',
			subject: 'application',
			name: 'GNU GPL v2.0',
			spdx: 'GPL-2.0-only',
			url: 'https://github.com/MariaDB/server/blob/main/COPYING',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 2 },
		memoryGiB: { minimum: 1, recommended: 4 },
		diskGiB: { minimum: 2, recommended: 2 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'text',
			name: 'database',
			label: 'Database name',
			mutability: 'immutable',
			minLength: 1,
			maxLength: IDENTIFIER_MAX_LENGTH,
			pattern: IDENTIFIER_PATTERN,
			default: 'app',
		},
		{
			kind: 'text',
			name: 'user',
			label: 'User name',
			description:
				'Created on first start with all privileges on the database.',
			mutability: 'immutable',
			minLength: 1,
			maxLength: IDENTIFIER_MAX_LENGTH,
			pattern: IDENTIFIER_PATTERN,
			default: 'app',
		},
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
			kind: 'generated',
			name: 'rootPassword',
			label: 'Root password',
			mutability: 'immutable',
			advanced: true,
			alphabet: 'alphanumeric',
			length: 32,
			reveal: true,
		},
		{
			kind: 'boolean',
			name: 'publicAccess',
			label: 'Public access',
			description:
				'Publish the database on a public address. Connections still need TLS and the password.',
			mutability: 'mutable',
			default: true,
		},
	],
	runtime: {
		env: {
			MARIADB_DATABASE: { kind: 'input', input: 'database' },
			MARIADB_USER: { kind: 'input', input: 'user' },
			MARIADB_PASSWORD: { kind: 'input', input: 'password' },
			MARIADB_ROOT_PASSWORD: { kind: 'input', input: 'rootPassword' },
			MARIADB_AUTO_UPGRADE: { kind: 'literal', value: '1' },
		},
		command: [
			{ kind: 'literal', value: 'docker-entrypoint.sh' },
			{ kind: 'literal', value: 'mariadbd' },
			{ kind: 'literal', value: '--require-secure-transport=ON' },
		],
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/var/lib/mysql',
			sizeGiB: { minimum: 1, default: 10, maximum: 2048 },
			description: 'The database files.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'db',
			label: 'MariaDB',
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
				command: ['healthcheck.sh', '--connect', '--innodb_initialized'],
			},
			startGraceSeconds: 600,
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
			id: 'database',
			label: 'Database',
			kind: 'text',
			value: { kind: 'input', input: 'database' },
			copyable: true,
		},
		{
			id: 'user',
			label: 'User',
			kind: 'text',
			value: { kind: 'input', input: 'user' },
			copyable: true,
		},
		{
			id: 'password',
			label: 'Password',
			kind: 'credential',
			value: { kind: 'input', input: 'password' },
			copyable: true,
		},
		{
			id: 'rootPassword',
			label: 'Root password',
			kind: 'credential',
			value: { kind: 'input', input: 'rootPassword' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'none' },
});
