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

const WEB_PORT = 8000;
const MAX_UPLOAD_BYTES = 209_715_200;
const USER_NAME_MAX_LENGTH = 150;
const TIME_ZONE_MAX_LENGTH = 64;

export const paperlessNgx = defineTemplate({
	id: 'paperless-ngx',
	version: {
		app: '3.6.0',
		upstream:
			'https://github.com/paperless-ngx/paperless-ngx/releases/tag/v3.6.0',
	},
	image: { kind: 'build' },
	presentation: {
		name: 'Paperless-ngx',
		tagline: 'Scan, OCR and search your paper documents',
		description:
			'Paperless-ngx turns scans and PDFs into a searchable archive: it runs OCR, tags and sorts documents automatically and keeps the originals. The SQLite database, search index, originals and archived PDFs are kept and backed up.',
		category: 'productivity',
		tags: ['documents', 'ocr', 'archive', 'pdf'],
		links: [
			{ label: 'Paperless-ngx docs', url: 'https://docs.paperless-ngx.com' },
		],
		availability: 'published',
		instructions: [
			'Sign in with the admin user and password shown on the deployment.',
			'Upload documents by dragging them onto the dashboard, or with the mobile apps and the REST API.',
			'The first start creates the database, so it can take a few minutes.',
		],
	},
	licences: [
		{
			id: 'paperlessNgx',
			subject: 'application',
			name: 'GNU GPL v3.0',
			spdx: 'GPL-3.0-only',
			url: 'https://github.com/paperless-ngx/paperless-ngx/blob/main/LICENSE',
			acceptance: { required: false },
		},
		{
			id: 'valkey',
			subject: 'application',
			name: 'BSD 3-Clause License (Valkey)',
			spdx: 'BSD-3-Clause',
			url: 'https://github.com/valkey-io/valkey/blob/unstable/COPYING',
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
			name: 'adminUser',
			label: 'Admin user',
			description: 'The administrator created on first start.',
			mutability: 'immutable',
			minLength: 1,
			maxLength: USER_NAME_MAX_LENGTH,
			pattern: {
				source: '[A-Za-z0-9@.+_-]+',
				message: 'Use letters, digits and @ . + - _',
			},
			default: 'admin',
		},
		{
			kind: 'generated',
			name: 'adminPassword',
			label: 'Admin password',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 24,
			reveal: true,
		},
		{
			kind: 'generated',
			name: 'secretKey',
			label: 'Session signing key',
			mutability: 'immutable',
			alphabet: 'base64url',
			length: 64,
			reveal: false,
		},
		{
			kind: 'enum',
			name: 'ocrLanguage',
			label: 'OCR language',
			description: 'The main language of your documents.',
			mutability: 'mutable',
			options: [
				{ value: 'eng', label: 'English' },
				{ value: 'deu', label: 'German' },
				{ value: 'fra', label: 'French' },
				{ value: 'ita', label: 'Italian' },
				{ value: 'spa', label: 'Spanish' },
			],
			default: 'eng',
		},
		{
			kind: 'text',
			name: 'timeZone',
			label: 'Time zone',
			description:
				'An IANA time zone such as Europe/Berlin, used for document dates.',
			mutability: 'mutable',
			minLength: 1,
			maxLength: TIME_ZONE_MAX_LENGTH,
			default: 'UTC',
		},
	],
	runtime: {
		env: {
			PAPERLESS_URL: { kind: 'exposure', exposure: 'web', field: 'url' },
			PAPERLESS_SECRET_KEY: { kind: 'input', input: 'secretKey' },
			PAPERLESS_ADMIN_USER: { kind: 'input', input: 'adminUser' },
			PAPERLESS_ADMIN_PASSWORD: { kind: 'input', input: 'adminPassword' },
			PAPERLESS_OCR_LANGUAGE: { kind: 'input', input: 'ocrLanguage' },
			PAPERLESS_TIME_ZONE: { kind: 'input', input: 'timeZone' },
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/usr/src/paperless/data',
			sizeGiB: { minimum: 1, default: 5, maximum: 100 },
			description:
				'The SQLite database, search index, classifier and task queue.',
			backup: true,
		},
		{
			name: 'media',
			mountPath: '/usr/src/paperless/media',
			sizeGiB: { minimum: 1, default: 20, maximum: 1024 },
			description: 'Original documents, archived PDFs and thumbnails.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Paperless-ngx',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			policy: {
				protocol: 'http',
				visibility: 'public',
				streaming: true,
				maxBodyBytes: MAX_UPLOAD_BYTES,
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
				port: WEB_PORT,
				path: '/accounts/login/',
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
		{
			id: 'adminUser',
			label: 'Admin user',
			kind: 'text',
			value: { kind: 'input', input: 'adminUser' },
			copyable: true,
		},
		{
			id: 'adminPassword',
			label: 'Admin password',
			kind: 'credential',
			value: { kind: 'input', input: 'adminPassword' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'same-major' },
});
