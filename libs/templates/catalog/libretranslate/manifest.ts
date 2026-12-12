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

const WEB_PORT = 5000;
const UNLIMITED_REQUESTS = '-1';
const NO_REQUESTS_WITHOUT_KEY = '0';

export const libretranslate = defineTemplate({
	id: 'libretranslate',
	version: {
		app: '1.10.0',
		upstream:
			'https://github.com/LibreTranslate/LibreTranslate/releases/tag/v1.10.0',
	},
	image: {
		kind: 'upstream',
		reference:
			'libretranslate/libretranslate:v1.10.0@sha256:6cf78d417741c979a12ba4f9731284b1e66066dc090c8c810174a442e0926ba2',
	},
	presentation: {
		name: 'LibreTranslate',
		tagline: 'Self-hosted machine translation API, no cloud required',
		description:
			'LibreTranslate translates text and documents with open Argos Translate models that run on your sandbox, through a web page and a JSON API. No text leaves your deployment. The language models download on first start.',
		category: 'ai',
		tags: ['translation', 'api', 'nlp'],
		links: [
			{ label: 'LibreTranslate docs', url: 'https://docs.libretranslate.com' },
		],
		availability: 'published',
		instructions: [
			'The first start downloads the language models, which can take several minutes.',
			'Each extra language costs download time and memory; list only the ones you need.',
			'To serve the API publicly, turn on API keys, create keys with ltmanage keys add in the sandbox terminal, then make the web address public.',
		],
	},
	licences: [
		{
			id: 'libretranslate',
			subject: 'application',
			name: 'GNU Affero General Public License v3.0',
			spdx: 'AGPL-3.0-only',
			url: 'https://github.com/LibreTranslate/LibreTranslate/blob/main/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 2, recommended: 4 },
		memoryGiB: { minimum: 4, recommended: 8 },
		diskGiB: { minimum: 6, recommended: 6 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'text',
			name: 'languages',
			label: 'Languages',
			description: 'Comma-separated language codes to load.',
			mutability: 'mutable',
			minLength: 2,
			maxLength: 512,
			pattern: {
				source:
					'[a-z]{2,3}(?:-[A-Za-z]{2,4})?(?:,[a-z]{2,3}(?:-[A-Za-z]{2,4})?)*',
				message: 'Use language codes separated by commas, such as en,de,fr',
			},
			default: 'en,es,fr,de,it,pt,zh,ja',
		},
		{
			kind: 'boolean',
			name: 'requireApiKeys',
			label: 'Require API keys',
			description:
				'Reject API requests that carry no key. Create keys with ltmanage keys add.',
			mutability: 'mutable',
			default: false,
		},
	],
	runtime: {
		env: {
			LT_LOAD_ONLY: { kind: 'input', input: 'languages' },
			LT_UPDATE_MODELS: { kind: 'literal', value: 'true' },
			LT_API_KEYS: {
				kind: 'switch',
				input: 'requireApiKeys',
				whenTrue: 'true',
				whenFalse: 'false',
			},
			LT_REQ_LIMIT: {
				kind: 'switch',
				input: 'requireApiKeys',
				whenTrue: NO_REQUESTS_WITHOUT_KEY,
				whenFalse: UNLIMITED_REQUESTS,
			},
		},
	},
	volumes: [
		{
			name: 'models',
			mountPath: '/home/libretranslate/.local',
			sizeGiB: { minimum: 2, default: 10, maximum: 100 },
			description:
				'Downloaded language models. They can be downloaded again, so they are not backed up.',
			backup: false,
		},
		{
			name: 'db',
			mountPath: '/app/db',
			sizeGiB: { minimum: 1, default: 1, maximum: 5 },
			description: 'The API key database.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'LibreTranslate',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			policy: { protocol: 'http', visibility: 'protected' },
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
			startGraceSeconds: 1800,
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
