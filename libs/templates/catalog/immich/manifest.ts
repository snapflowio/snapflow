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

const WEB_PORT = 2283;
const MAXIMUM_UPLOAD_BYTES = 1_073_741_824;
const TRANSFER_TIMEOUT_SECONDS = 600;
const POSTGRES_USER = 'postgres';
const PSQL = '/usr/lib/postgresql/17/bin/psql';
const POSTGRES_SOCKET_DIRECTORY = '/run/postgresql';

export const immich = defineTemplate({
	id: 'immich',
	version: {
		app: '3.4.2',
		upstream: 'https://github.com/immich-app/immich/releases/tag/v3.4.2',
	},
	image: { kind: 'build' },
	presentation: {
		name: 'Immich',
		tagline: 'Self-hosted photo and video backup with a Google Photos feel',
		description:
			'Immich backs up photos and videos from your phone, organises them on a timeline, in albums and on a map, and shares them with family. This template bundles the Immich server with its PostgreSQL database and Valkey queue in one sandbox; the machine-learning service for smart search and face recognition is not included.',
		category: 'media',
		tags: ['photos', 'videos', 'backup', 'gallery'],
		links: [
			{ label: 'Immich docs', url: 'https://docs.immich.app' },
			{ label: 'Immich mobile apps', url: 'https://immich.app/download' },
		],
		availability: 'preview',
		instructions: [
			'Open the web address and create the first account; it becomes the administrator.',
			'In Administration, Settings, Machine Learning, turn machine learning off, because this template does not run that service.',
			'After claiming the deployment the web address is public, so the mobile app can back up to it.',
		],
	},
	licences: [
		{
			id: 'immich',
			subject: 'application',
			name: 'GNU AGPL v3.0',
			spdx: 'AGPL-3.0-only',
			url: 'https://github.com/immich-app/immich/blob/main/LICENSE',
			acceptance: { required: false },
		},
		{
			id: 'postgresql',
			subject: 'image',
			name: 'PostgreSQL License',
			spdx: 'PostgreSQL',
			url: 'https://www.postgresql.org/about/licence/',
			acceptance: { required: false },
		},
		{
			id: 'vectorchord',
			subject: 'image',
			name: 'GNU AGPL v3.0 (VectorChord)',
			spdx: 'AGPL-3.0-only',
			url: 'https://github.com/pgsty/vchord/blob/main/LICENSE',
			acceptance: { required: false },
		},
		{
			id: 'pgvector',
			subject: 'image',
			name: 'PostgreSQL License (pgvector)',
			spdx: 'PostgreSQL',
			url: 'https://github.com/pgvector/pgvector/blob/master/LICENSE',
			acceptance: { required: false },
		},
		{
			id: 'valkey',
			subject: 'image',
			name: 'BSD 3-Clause License (Valkey)',
			spdx: 'BSD-3-Clause',
			url: 'https://github.com/valkey-io/valkey/blob/unstable/COPYING',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 2, recommended: 4 },
		memoryGiB: { minimum: 4, recommended: 6 },
		diskGiB: { minimum: 10, recommended: 10 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'generated',
			name: 'databasePassword',
			label: 'Database password',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 32,
			reveal: false,
		},
	],
	runtime: {
		env: {
			DB_PASSWORD: { kind: 'input', input: 'databasePassword' },
		},
	},
	volumes: [
		{
			name: 'library',
			mountPath: '/data',
			sizeGiB: { minimum: 10, default: 100, maximum: 2048 },
			description:
				'Original photos and videos, thumbnails, transcoded videos and database dumps.',
			backup: true,
		},
		{
			name: 'database',
			mountPath: '/var/lib/postgresql',
			sizeGiB: { minimum: 1, default: 5, maximum: 100 },
			description: 'The PostgreSQL database with albums, people and metadata.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Immich',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			firstRunClaim: true,
			policy: {
				protocol: 'http',
				visibility: 'public',
				maxBodyBytes: MAXIMUM_UPLOAD_BYTES,
				readTimeoutSeconds: TRANSFER_TIMEOUT_SECONDS,
				sendTimeoutSeconds: TRANSFER_TIMEOUT_SECONDS,
				streaming: true,
			},
		},
	],
	workload: {
		stopSignal: 'SIGTERM',
		stopGracePeriodSeconds: 120,
		restartPolicy: { kind: 'on-failure' },
		save: {
			prepare: [
				{
					kind: 'exec',
					command: [
						'setpriv',
						`--reuid=${POSTGRES_USER}`,
						`--regid=${POSTGRES_USER}`,
						'--init-groups',
						'--',
						PSQL,
						'--no-psqlrc',
						'--quiet',
						`--host=${POSTGRES_SOCKET_DIRECTORY}`,
						'--dbname=postgres',
						'--command=CHECKPOINT',
					],
				},
			],
			resume: [],
			timeoutSeconds: 60,
		},
		readiness: {
			probe: {
				kind: 'http',
				port: WEB_PORT,
				path: '/api/server/ping',
				expectStatus: 200,
			},
			startGraceSeconds: 1200,
			intervalSeconds: 10,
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
