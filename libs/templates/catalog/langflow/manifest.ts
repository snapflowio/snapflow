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

const WEB_PORT = 7860;
const CONFIG_DIRECTORY = '/app/langflow';
const FLOW_TIMEOUT_SECONDS = 600;
const FERNET_KEY_LENGTH = 43;

export const langflow = defineTemplate({
	id: 'langflow',
	version: {
		app: '1.14.0',
		upstream: 'https://github.com/langflow-ai/langflow/releases/tag/v1.14.0',
	},
	image: {
		kind: 'upstream',
		reference:
			'langflowai/langflow:1.14.0@sha256:2f1bea9dc34afd818bdbe7bf6eca8a1e528459ae0422e3369816108357dcf90b',
	},
	presentation: {
		name: 'Langflow',
		tagline: 'Visual builder for AI agents and RAG pipelines',
		description:
			'Langflow is a drag-and-drop builder for AI agents, RAG pipelines and LLM workflows. Every flow can be called as an API. Flows, users and encrypted API keys are kept in an SQLite database on a backed-up volume.',
		category: 'ai',
		tags: ['llm', 'agents', 'rag', 'workflow'],
		links: [{ label: 'Langflow docs', url: 'https://docs.langflow.org' }],
		availability: 'published',
		instructions: [
			'Open the web address and sign in with the superuser name and password shown on the deployment.',
			'Add your model provider API keys under Settings, Global Variables; they are encrypted with the deployment key.',
			'New users that sign up stay inactive until the superuser activates them.',
		],
	},
	licences: [
		{
			id: 'langflow',
			subject: 'application',
			name: 'MIT License',
			spdx: 'MIT',
			url: 'https://github.com/langflow-ai/langflow/blob/main/LICENSE',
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
			kind: 'text',
			name: 'superuser',
			label: 'Superuser name',
			mutability: 'immutable',
			minLength: 1,
			maxLength: 64,
			pattern: {
				source: '[A-Za-z0-9._-]+',
				message: 'Use letters, digits and . _ -',
			},
			default: 'admin',
		},
		{
			kind: 'generated',
			name: 'superuserPassword',
			label: 'Superuser password',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 32,
			reveal: true,
		},
		{
			kind: 'generated',
			name: 'secretKey',
			label: 'Encryption key',
			description: 'Encrypts the stored API keys; it never changes.',
			mutability: 'immutable',
			alphabet: 'base64url',
			length: FERNET_KEY_LENGTH,
			reveal: false,
		},
	],
	runtime: {
		env: {
			LANGFLOW_CONFIG_DIR: { kind: 'literal', value: CONFIG_DIRECTORY },
			LANGFLOW_SAVE_DB_IN_CONFIG_DIR: { kind: 'literal', value: 'true' },
			LANGFLOW_AUTO_LOGIN: { kind: 'literal', value: 'false' },
			LANGFLOW_SUPERUSER: { kind: 'input', input: 'superuser' },
			LANGFLOW_SUPERUSER_PASSWORD: {
				kind: 'input',
				input: 'superuserPassword',
			},
			LANGFLOW_SECRET_KEY: { kind: 'input', input: 'secretKey' },
			LANGFLOW_NEW_USER_IS_ACTIVE: { kind: 'literal', value: 'false' },
			DO_NOT_TRACK: { kind: 'literal', value: 'true' },
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: CONFIG_DIRECTORY,
			sizeGiB: { minimum: 1, default: 5, maximum: 100 },
			description:
				'The SQLite database with flows, users and encrypted keys, plus uploaded files.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Langflow',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			policy: {
				protocol: 'http',
				visibility: 'public',
				readTimeoutSeconds: FLOW_TIMEOUT_SECONDS,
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
				path: '/health',
				expectStatus: 200,
			},
			startGraceSeconds: 600,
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
			id: 'superuser',
			label: 'Superuser',
			kind: 'text',
			value: { kind: 'input', input: 'superuser' },
			copyable: true,
		},
		{
			id: 'superuserPassword',
			label: 'Superuser password',
			kind: 'credential',
			value: { kind: 'input', input: 'superuserPassword' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'same-major' },
});
