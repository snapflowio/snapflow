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

const PULL_DEFAULT_MODEL_SCRIPT =
	'if [ "$2" = true ]; then (timeout 300 sh -c \'until ollama list >/dev/null 2>&1; do sleep 1; done\' && ollama pull "$1") & fi; exec bash /app/backend/start.sh';

export const ollamaOpenWebui = defineTemplate({
	id: 'ollama-open-webui',
	version: {
		app: '0.14.0',
		upstream: 'https://github.com/open-webui/open-webui/releases/tag/v0.14.0',
	},
	image: {
		kind: 'upstream',
		reference:
			'ghcr.io/open-webui/open-webui:v0.14.0-ollama@sha256:b502f37f6c09750f700d3c7974f73ebace7dc3b3c4d2a40cc5fbcc6d790c72eb',
	},
	presentation: {
		name: 'Ollama + Open WebUI',
		tagline: 'A private ChatGPT-style assistant running open models',
		description:
			'Open WebUI with a bundled Ollama server. Chat with open-weight language models that run entirely on your sandbox, on the CPU or on a GPU. The first account you create becomes the administrator; new sign-ups are disabled.',
		category: 'ai',
		tags: ['llm', 'chat', 'ollama', 'gpu'],
		links: [
			{ label: 'Open WebUI docs', url: 'https://docs.openwebui.com' },
			{ label: 'Ollama model library', url: 'https://ollama.com/library' },
		],
		availability: 'published',
		monochromeIcon: true,
		instructions: [
			'Open the web address and create the first account; it becomes the administrator.',
			'The default model downloads in the background after the first start; it appears in the model list when the download finishes.',
			'Pull more models from Admin Panel, Settings, Models.',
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
		{
			id: 'ollama',
			subject: 'application',
			name: 'MIT License (Ollama)',
			spdx: 'MIT',
			url: 'https://github.com/ollama/ollama/blob/main/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 4, recommended: 8 },
		memoryGiB: { minimum: 8, recommended: 16 },
		diskGiB: { minimum: 20, recommended: 30 },
		gpu: { mode: 'optional', minimumMemoryGiB: 8 },
	},
	inputs: [
		{
			kind: 'enum',
			name: 'accelerator',
			label: 'Accelerator',
			description:
				'Run models on the CPU, or on a GPU with at least 8 GiB of memory.',
			mutability: 'mutable',
			options: [
				{ value: 'cpu', label: 'CPU' },
				{
					value: 'gpu',
					label: 'GPU',
					description: 'Places the deployment on a machine with a GPU.',
					requires: { gpuMemoryGiB: 8 },
				},
			],
			default: 'cpu',
		},
		{
			kind: 'enum',
			name: 'defaultModel',
			label: 'Default model',
			description:
				'Selected for new chats. Larger models need a GPU with the stated memory.',
			mutability: 'mutable',
			options: [
				{
					value: 'qwen3.5:4b',
					label: 'Qwen 3.5 4B',
					description: '3.1 GiB download; runs on the CPU.',
					requires: { memoryGiB: 8 },
				},
				{
					value: 'llama3.2:3b',
					label: 'Llama 3.2 3B',
					description: '1.9 GiB download; runs on the CPU.',
					requires: { memoryGiB: 8 },
				},
				{
					value: 'qwen3.5:9b',
					label: 'Qwen 3.5 9B',
					description: '6.1 GiB download; needs 8 GiB of GPU memory.',
					requires: { gpuMemoryGiB: 8, memoryGiB: 12 },
				},
				{
					value: 'gemma4:12b',
					label: 'Gemma 4 12B',
					description: '7.5 GiB download; needs 12 GiB of GPU memory.',
					requires: { gpuMemoryGiB: 12, memoryGiB: 16 },
				},
				{
					value: 'gpt-oss:20b',
					label: 'gpt-oss 20B',
					description: '12.9 GiB download; needs 16 GiB of GPU memory.',
					requires: { gpuMemoryGiB: 16, memoryGiB: 16 },
				},
				{
					value: 'qwen3.5:27b',
					label: 'Qwen 3.5 27B',
					description: '16.3 GiB download; needs 24 GiB of GPU memory.',
					requires: { gpuMemoryGiB: 24, memoryGiB: 24 },
				},
			],
			default: 'qwen3.5:4b',
		},
		{
			kind: 'boolean',
			name: 'pullOnStart',
			label: 'Download the default model on start',
			description:
				'Pulls the default model in the background each time the app starts; models already on disk are only checked for updates.',
			mutability: 'mutable',
			default: true,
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
			DEFAULT_MODELS: { kind: 'input', input: 'defaultModel' },
		},
		command: [
			{ kind: 'literal', value: 'bash' },
			{ kind: 'literal', value: '-c' },
			{ kind: 'literal', value: PULL_DEFAULT_MODEL_SCRIPT },
			{ kind: 'literal', value: 'ollama-open-webui' },
			{ kind: 'input', input: 'defaultModel' },
			{
				kind: 'switch',
				input: 'pullOnStart',
				whenTrue: 'true',
				whenFalse: 'false',
			},
		],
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
		{
			name: 'models',
			mountPath: '/root/.ollama',
			sizeGiB: { minimum: 20, default: 50, maximum: 500 },
			description:
				'Downloaded Ollama models. They can be downloaded again, so this volume is not backed up.',
			backup: false,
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
				port: WEB_PORT,
				path: '/health',
				expectStatus: 200,
			},
			startGraceSeconds: 900,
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
