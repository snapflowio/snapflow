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

const WEB_PORT = 3001;
const STORAGE_DIRECTORY = '/app/server/storage';
const MAXIMUM_DOCUMENT_BYTES = 268_435_456;
const SIGNING_SECRET_LENGTH = 48;

export const anythingllm = defineTemplate({
	id: 'anythingllm',
	version: {
		app: '1.21.0',
		upstream:
			'https://github.com/Mintplex-Labs/anything-llm/releases/tag/v1.21.0',
	},
	image: {
		kind: 'upstream',
		reference:
			'mintplexlabs/anythingllm:1.21.0@sha256:7e2815041a52827b60144367091d8d1277548e8ecfb5accd88b1b81f70f26f86',
	},
	presentation: {
		name: 'AnythingLLM',
		tagline: 'All-in-one private ChatGPT with documents, RAG and agents',
		description:
			'AnythingLLM chats with your documents, websites and agents through the model provider you choose, from OpenAI and Anthropic to a local Ollama. Workspaces, users, uploaded documents and the built-in LanceDB vector store are kept on a backed-up volume.',
		category: 'ai',
		tags: ['llm', 'chat', 'rag', 'agents'],
		links: [{ label: 'AnythingLLM docs', url: 'https://docs.anythingllm.com' }],
		availability: 'published',
		monochromeIcon: true,
		instructions: [
			'Open the web address and finish onboarding: pick a model provider and set the administrator password or multi-user mode.',
			'Upload documents into a workspace to chat with them.',
		],
	},
	licences: [
		{
			id: 'anythingllm',
			subject: 'application',
			name: 'MIT License',
			spdx: 'MIT',
			url: 'https://github.com/Mintplex-Labs/anything-llm/blob/master/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 2, recommended: 2 },
		memoryGiB: { minimum: 2, recommended: 4 },
		diskGiB: { minimum: 8, recommended: 8 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'generated',
			name: 'jwtSecret',
			label: 'Session signing key',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: SIGNING_SECRET_LENGTH,
			reveal: false,
		},
		{
			kind: 'generated',
			name: 'sigKey',
			label: 'Encryption key',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: SIGNING_SECRET_LENGTH,
			reveal: false,
		},
		{
			kind: 'generated',
			name: 'sigSalt',
			label: 'Encryption salt',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: SIGNING_SECRET_LENGTH,
			reveal: false,
		},
	],
	runtime: {
		env: {
			STORAGE_DIR: { kind: 'literal', value: STORAGE_DIRECTORY },
			SERVER_PORT: { kind: 'literal', value: String(WEB_PORT) },
			JWT_SECRET: { kind: 'input', input: 'jwtSecret' },
			SIG_KEY: { kind: 'input', input: 'sigKey' },
			SIG_SALT: { kind: 'input', input: 'sigSalt' },
			VECTOR_DB: { kind: 'literal', value: 'lancedb' },
			DISABLE_TELEMETRY: { kind: 'literal', value: 'true' },
		},
	},
	volumes: [
		{
			name: 'storage',
			mountPath: STORAGE_DIRECTORY,
			sizeGiB: { minimum: 2, default: 10, maximum: 500 },
			description:
				'The SQLite database, uploaded documents, the LanceDB vectors and downloaded models.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'AnythingLLM',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			firstRunClaim: true,
			policy: {
				protocol: 'http',
				visibility: 'protected',
				maxBodyBytes: MAXIMUM_DOCUMENT_BYTES,
				streaming: true,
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
				path: '/api/ping',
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
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'same-major' },
});
