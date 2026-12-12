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

const WEB_PORT = 8080;
const GENERATION_TIMEOUT_SECONDS = 600;
const URL_MAX_LENGTH = 512;
const API_KEY_MAX_LENGTH = 512;
const FIRST_START_NOTE =
	'Used on the first start only; change it later in Admin Panel, Settings, Connections.';

export const openWebui = defineTemplate({
	id: 'open-webui',
	version: {
		app: '0.14.0',
		upstream: 'https://github.com/open-webui/open-webui/releases/tag/v0.14.0',
	},
	image: {
		kind: 'upstream',
		reference:
			'ghcr.io/open-webui/open-webui:v0.14.0@sha256:91698f9fdb11b70a07db780f95a1d4dd06ffdfa36a0830424bb0ff4312e12c10',
	},
	presentation: {
		name: 'Open WebUI',
		tagline: 'ChatGPT-style interface for OpenAI-compatible and Ollama models',
		description:
			'Open WebUI is a chat interface for any OpenAI-compatible API or Ollama server, with documents, web search, tools and multiple users. No model runs on the sandbox itself; to run open models locally, deploy Ollama + Open WebUI instead. The first account you create becomes the administrator; new sign-ups are disabled.',
		category: 'ai',
		tags: ['llm', 'chat', 'openai', 'rag'],
		links: [{ label: 'Open WebUI docs', url: 'https://docs.openwebui.com' }],
		availability: 'published',
		monochromeIcon: true,
		instructions: [
			'Open the web address and create the first account; it becomes the administrator.',
			'Add or change model connections in Admin Panel, Settings, Connections.',
			'The first start downloads the embedding model, so it can take a few minutes.',
		],
	},
	licences: [
		{
			id: 'openWebui',
			subject: 'application',
			name: 'Open WebUI License',
			url: 'https://github.com/open-webui/open-webui/blob/main/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 2, recommended: 2 },
		memoryGiB: { minimum: 2, recommended: 4 },
		diskGiB: { minimum: 12, recommended: 15 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'secret',
			name: 'openaiApiKey',
			label: 'OpenAI API key',
			description: FIRST_START_NOTE,
			mutability: 'immutable',
			minLength: 0,
			maxLength: API_KEY_MAX_LENGTH,
			required: false,
			reveal: false,
		},
		{
			kind: 'text',
			name: 'openaiBaseUrl',
			label: 'OpenAI-compatible API URL',
			description: FIRST_START_NOTE,
			mutability: 'immutable',
			advanced: true,
			minLength: 1,
			maxLength: URL_MAX_LENGTH,
			default: 'https://api.openai.com/v1',
		},
		{
			kind: 'boolean',
			name: 'useOllama',
			label: 'Connect to Ollama',
			description: FIRST_START_NOTE,
			mutability: 'immutable',
			default: false,
		},
		{
			kind: 'text',
			name: 'ollamaBaseUrl',
			label: 'Ollama URL',
			description: `The address of an Ollama server, including its port 11434. ${FIRST_START_NOTE}`,
			mutability: 'immutable',
			minLength: 0,
			maxLength: URL_MAX_LENGTH,
			default: '',
		},
		{
			kind: 'generated',
			name: 'webuiSecretKey',
			label: 'Session signing key',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 48,
			reveal: false,
		},
	],
	runtime: {
		env: {
			WEBUI_SECRET_KEY: { kind: 'input', input: 'webuiSecretKey' },
			WEBUI_URL: { kind: 'exposure', exposure: 'web', field: 'url' },
			ENABLE_SIGNUP: { kind: 'literal', value: 'false' },
			OPENAI_API_KEY: { kind: 'input', input: 'openaiApiKey' },
			OPENAI_API_BASE_URL: { kind: 'input', input: 'openaiBaseUrl' },
			ENABLE_OLLAMA_API: {
				kind: 'switch',
				input: 'useOllama',
				whenTrue: 'true',
				whenFalse: 'false',
			},
			OLLAMA_BASE_URL: { kind: 'input', input: 'ollamaBaseUrl' },
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/app/backend/data',
			sizeGiB: { minimum: 2, default: 5, maximum: 100 },
			description:
				'Accounts, chats, settings, uploaded documents and the embedding model cache.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Open WebUI',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			firstRunClaim: true,
			policy: {
				protocol: 'http',
				visibility: 'protected',
				streaming: true,
				readTimeoutSeconds: GENERATION_TIMEOUT_SECONDS,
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
	upgrade: { dataCompatibility: 'any' },
});
