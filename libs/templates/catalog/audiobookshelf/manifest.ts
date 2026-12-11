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

const WEB_PORT = 80;
const MAXIMUM_UPLOAD_BYTES = 1_073_741_824;

export const audiobookshelf = defineTemplate({
	id: 'audiobookshelf',
	version: {
		app: '2.38.0',
		upstream: 'https://github.com/advplyr/audiobookshelf/releases/tag/v2.38.0',
	},
	image: {
		kind: 'upstream',
		reference:
			'ghcr.io/advplyr/audiobookshelf:2.38.0@sha256:60064c23f32fd9099fd39e82c5132c51701d1221135bbca04cd099b589e1edc3',
	},
	presentation: {
		name: 'Audiobookshelf',
		tagline: 'Audiobook and podcast server with mobile apps',
		description:
			'Audiobookshelf streams your audiobooks, ebooks and podcasts to the browser and to its Android and iOS apps, keeps listening progress in sync and downloads new podcast episodes on a schedule. Books can be uploaded from the web interface.',
		category: 'media',
		tags: ['audiobooks', 'podcasts', 'ebooks'],
		links: [
			{
				label: 'Audiobookshelf docs',
				url: 'https://www.audiobookshelf.org/docs',
			},
		],
		availability: 'published',
		instructions: [
			'Open the web address and create the root account.',
			'Add a library that points at /audiobooks or /podcasts, then upload books from the web interface.',
			'After that you can make the web address public so the mobile apps can connect.',
		],
	},
	licences: [
		{
			id: 'audiobookshelf',
			subject: 'application',
			name: 'GNU General Public License v3.0',
			spdx: 'GPL-3.0-only',
			url: 'https://github.com/advplyr/audiobookshelf/blob/master/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 2 },
		memoryGiB: { minimum: 1, recommended: 2 },
		diskGiB: { minimum: 2, recommended: 2 },
		gpu: 'none',
	},
	inputs: [],
	runtime: { env: {} },
	volumes: [
		{
			name: 'config',
			mountPath: '/config',
			sizeGiB: { minimum: 1, default: 1, maximum: 20 },
			description: 'The database, users and settings.',
			backup: true,
		},
		{
			name: 'metadata',
			mountPath: '/metadata',
			sizeGiB: { minimum: 1, default: 5, maximum: 100 },
			description:
				'Covers, the cache and the backups Audiobookshelf makes itself.',
			backup: true,
		},
		{
			name: 'audiobooks',
			mountPath: '/audiobooks',
			sizeGiB: { minimum: 5, default: 50, maximum: 2048 },
			description:
				'Your audiobook library. It can be large, so it is not backed up.',
			backup: false,
		},
		{
			name: 'podcasts',
			mountPath: '/podcasts',
			sizeGiB: { minimum: 1, default: 10, maximum: 500 },
			description:
				'Downloaded podcast episodes. They can be downloaded again, so they are not backed up.',
			backup: false,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Audiobookshelf',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			firstRunClaim: true,
			policy: {
				protocol: 'http',
				visibility: 'protected',
				maxBodyBytes: MAXIMUM_UPLOAD_BYTES,
				streaming: true,
			},
		},
	],
	workload: {
		stopSignal: 'SIGTERM',
		stopGracePeriodSeconds: 30,
		restartPolicy: { kind: 'on-failure' },
		readiness: {
			probe: { kind: 'http', port: WEB_PORT, path: '/ping', expectStatus: 200 },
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
	upgrade: { dataCompatibility: 'any' },
});
