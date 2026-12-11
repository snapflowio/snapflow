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

const HTTP_PORT = 6333;
const GRPC_PORT = 6334;
const MAX_REQUEST_BYTES = 268_435_456;

export const qdrant = defineTemplate({
	id: 'qdrant',
	version: {
		app: '1.20.3',
		upstream: 'https://github.com/qdrant/qdrant/releases/tag/v1.20.3',
	},
	image: {
		kind: 'upstream',
		reference:
			'qdrant/qdrant:v1.20.3@sha256:688a2aad51c5d5321b475f797ba54d706c712988b80a20d4a56bc70b321f3649',
	},
	presentation: {
		name: 'Qdrant',
		tagline: 'Vector database for semantic search and RAG',
		description:
			'Qdrant stores embeddings with payloads and serves filtered vector search over REST and gRPC, with a web dashboard. Every request needs the generated API key. Collections and snapshots are kept and backed up.',
		category: 'database',
		tags: ['vector', 'embeddings', 'search', 'rag'],
		links: [
			{ label: 'Qdrant docs', url: 'https://qdrant.tech/documentation/' },
		],
		availability: 'published',
		instructions: [
			'Send the API key shown under credentials in the api-key header, or enter it in the dashboard at /dashboard.',
			'Turn on gRPC access to use the gRPC address with your client.',
		],
	},
	licences: [
		{
			id: 'qdrant',
			subject: 'application',
			name: 'Apache License 2.0',
			spdx: 'Apache-2.0',
			url: 'https://github.com/qdrant/qdrant/blob/master/LICENSE',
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
			kind: 'generated',
			name: 'apiKey',
			label: 'API key',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 48,
			reveal: true,
		},
		{
			kind: 'boolean',
			name: 'grpcAccess',
			label: 'gRPC access',
			description: 'Publish the gRPC API on its own public address.',
			mutability: 'mutable',
			default: false,
		},
	],
	runtime: {
		env: {
			QDRANT__SERVICE__API_KEY: { kind: 'input', input: 'apiKey' },
			QDRANT__STORAGE__SNAPSHOTS_PATH: {
				kind: 'literal',
				value: '/qdrant/storage/snapshots',
			},
			QDRANT__TELEMETRY_DISABLED: { kind: 'literal', value: 'true' },
		},
	},
	volumes: [
		{
			name: 'storage',
			mountPath: '/qdrant/storage',
			sizeGiB: { minimum: 1, default: 10, maximum: 1024 },
			description: 'Collections, their write-ahead logs and snapshots.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'api',
			label: 'REST API and dashboard',
			port: HTTP_PORT,
			publish: 'always',
			primary: true,
			policy: {
				protocol: 'http',
				visibility: 'public',
				maxBodyBytes: MAX_REQUEST_BYTES,
			},
		},
		{
			name: 'grpc',
			label: 'gRPC API',
			port: GRPC_PORT,
			publish: { input: 'grpcAccess' },
			policy: {
				protocol: 'http',
				visibility: 'public',
				maxBodyBytes: MAX_REQUEST_BYTES,
				streaming: true,
				upstreamProtocol: 'h2c',
			},
		},
	],
	workload: {
		stopSignal: 'SIGTERM',
		stopGracePeriodSeconds: 60,
		restartPolicy: { kind: 'on-failure' },
		readiness: {
			probe: {
				kind: 'http',
				port: HTTP_PORT,
				path: '/readyz',
				expectStatus: 200,
			},
			startGraceSeconds: 300,
			intervalSeconds: 5,
		},
		autoStop: 'never',
	},
	externalProbe: {
		kind: 'http',
		exposure: 'api',
		path: '/healthz',
		expectStatus: 200,
	},
	outputs: [
		{
			id: 'apiUrl',
			label: 'REST API',
			kind: 'url',
			value: { kind: 'exposure', exposure: 'api', field: 'url' },
			copyable: true,
		},
		{
			id: 'grpcUrl',
			label: 'gRPC API',
			kind: 'url',
			value: { kind: 'exposure', exposure: 'grpc', field: 'url' },
			copyable: true,
		},
		{
			id: 'apiKey',
			label: 'API key',
			kind: 'credential',
			value: { kind: 'input', input: 'apiKey' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'same-major' },
});
