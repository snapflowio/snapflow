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

const DATABASE_PORT = 5432;

const IDENTIFIER_PATTERN = {
	source: '[a-z_][a-z0-9_]*',
	message:
		'Use lowercase letters, digits and underscores, starting with a letter or underscore',
};

export const postgres = defineTemplate({
	id: 'postgres',
	version: {
		app: '18.7',
		upstream: 'https://www.postgresql.org/docs/release/18.7/',
	},
	image: { kind: 'build' },
	presentation: {
		name: 'PostgreSQL 18',
		tagline: 'A PostgreSQL 18 database with TLS and a generated password',
		description:
			'PostgreSQL 18 from the official image. Network connections must use TLS and SCRAM password authentication; a self-signed certificate is created on first start. The data folder is kept and backed up. Major versions are separate templates.',
		category: 'database',
		tags: ['postgresql', 'sql', 'database'],
		links: [
			{
				label: 'PostgreSQL 18 docs',
				url: 'https://www.postgresql.org/docs/18/',
			},
		],
		availability: 'published',
		instructions: [
			'Connect with the address, database, user and password shown on the deployment, using sslmode=require.',
			'The certificate is self-signed, so verify-ca and verify-full need the server certificate from /var/lib/postgresql/tls.',
			'Turn off public access to keep the database off the internet.',
		],
	},
	licences: [
		{
			id: 'postgresql',
			subject: 'application',
			name: 'PostgreSQL License',
			spdx: 'PostgreSQL',
			url: 'https://www.postgresql.org/about/licence/',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 2 },
		memoryGiB: { minimum: 2, recommended: 4 },
		diskGiB: { minimum: 4, recommended: 5 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'text',
			name: 'database',
			label: 'Database name',
			mutability: 'immutable',
			minLength: 1,
			maxLength: 63,
			pattern: IDENTIFIER_PATTERN,
			default: 'app',
		},
		{
			kind: 'text',
			name: 'user',
			label: 'User name',
			description: 'The superuser created on first start.',
			mutability: 'immutable',
			minLength: 1,
			maxLength: 63,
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
			POSTGRES_DB: { kind: 'input', input: 'database' },
			POSTGRES_USER: { kind: 'input', input: 'user' },
			POSTGRES_PASSWORD: { kind: 'input', input: 'password' },
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/var/lib/postgresql',
			sizeGiB: { minimum: 1, default: 10, maximum: 2048 },
			description: 'The database cluster and its TLS certificate.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'db',
			label: 'PostgreSQL',
			port: DATABASE_PORT,
			publish: { input: 'publicAccess' },
			primary: true,
			reservePort: true,
			policy: { protocol: 'tcp' },
		},
	],
	workload: {
		stopSignal: 'SIGINT',
		stopGracePeriodSeconds: 60,
		restartPolicy: { kind: 'on-failure' },
		save: {
			prepare: [
				{
					kind: 'exec',
					command: [
						'sh',
						'-c',
						'exec psql --no-psqlrc --quiet --host=/var/run/postgresql --username="$POSTGRES_USER" --dbname=template1 --command=CHECKPOINT',
					],
				},
			],
			resume: [],
			timeoutSeconds: 60,
		},
		readiness: {
			probe: {
				kind: 'exec',
				command: [
					'pg_isready',
					'--quiet',
					'--host=127.0.0.1',
					`--port=${DATABASE_PORT}`,
				],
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
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'none' },
});
