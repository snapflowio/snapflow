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

const S3_PORT = 9000;
const CONSOLE_PORT = 9001;
const HEALTH_PATH = '/health';
const HEALTHY_STATUS = 200;
const MAXIMUM_OBJECT_PART_BYTES = 1_073_741_824;
const TRANSFER_TIMEOUT_SECONDS = 3600;
const ACCESS_KEY_LENGTH = 20;
const SECRET_KEY_LENGTH = 40;

export const rustfs = defineTemplate({
	id: 'rustfs',
	version: {
		app: '1.0.7',
		upstream: 'https://github.com/rustfs/rustfs/releases/tag/1.0.7',
	},
	image: {
		kind: 'upstream',
		reference:
			'rustfs/rustfs:1.0.7@sha256:69bd3c4d8d79b74723bfd68c9fbd9085155d4d4b44a5a136d87502f3075cc68c',
	},
	presentation: {
		name: 'RustFS',
		tagline: 'S3-compatible object storage with a web console',
		description:
			'RustFS is S3-compatible object storage written in Rust, with buckets, versioning, presigned URLs and a web console. Use it with any S3 SDK or tool. Objects are kept on a backed-up volume.',
		category: 'storage',
		tags: ['s3', 'object-storage'],
		links: [{ label: 'RustFS docs', url: 'https://docs.rustfs.com' }],
		availability: 'preview',
		instructions: [
			'Point S3 clients at the S3 address with the access key and secret key shown on the deployment, using path-style requests.',
			'Single uploads are limited to 1 GiB; S3 clients send larger files as multipart uploads.',
			'Sign in to the console with the same access key and secret key.',
		],
	},
	licences: [
		{
			id: 'rustfs',
			subject: 'application',
			name: 'Apache License 2.0',
			spdx: 'Apache-2.0',
			url: 'https://github.com/rustfs/rustfs/blob/main/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 2 },
		memoryGiB: { minimum: 1, recommended: 2 },
		diskGiB: { minimum: 2, recommended: 2 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'generated',
			name: 'accessKey',
			label: 'Access key',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: ACCESS_KEY_LENGTH,
			reveal: true,
		},
		{
			kind: 'generated',
			name: 'secretKey',
			label: 'Secret key',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: SECRET_KEY_LENGTH,
			reveal: true,
		},
	],
	runtime: {
		env: {
			RUSTFS_ACCESS_KEY: { kind: 'input', input: 'accessKey' },
			RUSTFS_SECRET_KEY: { kind: 'input', input: 'secretKey' },
			RUSTFS_CONSOLE_ENABLE: { kind: 'literal', value: 'true' },
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/data',
			sizeGiB: { minimum: 1, default: 50, maximum: 2048 },
			description: 'Buckets, objects and their metadata.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 's3',
			label: 'S3 API',
			port: S3_PORT,
			publish: 'always',
			primary: true,
			policy: {
				protocol: 'http',
				visibility: 'public',
				maxBodyBytes: MAXIMUM_OBJECT_PART_BYTES,
				readTimeoutSeconds: TRANSFER_TIMEOUT_SECONDS,
				sendTimeoutSeconds: TRANSFER_TIMEOUT_SECONDS,
				streaming: true,
			},
		},
		{
			name: 'console',
			label: 'Console',
			port: CONSOLE_PORT,
			publish: 'always',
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
				port: S3_PORT,
				path: HEALTH_PATH,
				expectStatus: HEALTHY_STATUS,
			},
			startGraceSeconds: 120,
			intervalSeconds: 5,
		},
		autoStop: 'never',
	},
	externalProbe: {
		kind: 'http',
		exposure: 's3',
		path: HEALTH_PATH,
		expectStatus: HEALTHY_STATUS,
	},
	outputs: [
		{
			id: 's3Url',
			label: 'S3 address',
			kind: 'url',
			value: { kind: 'exposure', exposure: 's3', field: 'url' },
			copyable: true,
		},
		{
			id: 'consoleUrl',
			label: 'Console',
			kind: 'url',
			value: { kind: 'exposure', exposure: 'console', field: 'url' },
			copyable: true,
		},
		{
			id: 'accessKey',
			label: 'Access key',
			kind: 'credential',
			value: { kind: 'input', input: 'accessKey' },
			copyable: true,
		},
		{
			id: 'secretKey',
			label: 'Secret key',
			kind: 'credential',
			value: { kind: 'input', input: 'secretKey' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'same-major' },
});
