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

const WEB_PORT = 8096;
const STREAM_TIMEOUT_SECONDS = 3600;

export const jellyfin = defineTemplate({
	id: 'jellyfin',
	version: {
		app: '12.4',
		upstream: 'https://github.com/jellyfin/jellyfin/releases/tag/v12.4',
	},
	image: {
		kind: 'upstream',
		reference:
			'jellyfin/jellyfin:12.4@sha256:fea863d0cd9ec445985d9c75fc6ed64e38a1d2766cf0c250a33d553f4fc1b771',
	},
	presentation: {
		name: 'Jellyfin',
		tagline: 'Stream your movies, shows and music to any device',
		description:
			'Jellyfin organises your movies, shows, music and photos and streams them to browsers, phones and TVs, transcoding on the CPU when a device needs it. The settings, library database and metadata are backed up; the media volume is not, because it is usually large.',
		category: 'media',
		tags: ['media-server', 'streaming', 'movies', 'music'],
		links: [
			{ label: 'Jellyfin docs', url: 'https://jellyfin.org/docs/' },
			{ label: 'Jellyfin clients', url: 'https://jellyfin.org/downloads/' },
		],
		availability: 'published',
		instructions: [
			'Open the web address and finish the setup wizard; it creates the administrator account.',
			'Jellyfin has no upload page: copy media into /media with the Snapflow file tools, then add /media as a library.',
			'Connect the Jellyfin apps on your phone or TV with the web address.',
		],
	},
	licences: [
		{
			id: 'jellyfin',
			subject: 'application',
			name: 'GNU GPL v2.0',
			spdx: 'GPL-2.0-only',
			url: 'https://github.com/jellyfin/jellyfin/blob/master/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 2, recommended: 4 },
		memoryGiB: { minimum: 2, recommended: 4 },
		diskGiB: { minimum: 3, recommended: 3 },
		gpu: 'none',
	},
	inputs: [],
	runtime: {
		env: {
			JELLYFIN_PublishedServerUrl: {
				kind: 'exposure',
				exposure: 'web',
				field: 'url',
			},
		},
	},
	volumes: [
		{
			name: 'config',
			mountPath: '/config',
			sizeGiB: { minimum: 1, default: 5, maximum: 100 },
			description: 'Settings, users, the library database and metadata.',
			backup: true,
		},
		{
			name: 'cache',
			mountPath: '/cache',
			sizeGiB: { minimum: 1, default: 10, maximum: 200 },
			description:
				'Transcodes and image cache. Jellyfin rebuilds it, so it is not backed up.',
			backup: false,
		},
		{
			name: 'media',
			mountPath: '/media',
			sizeGiB: { minimum: 10, default: 100, maximum: 2048 },
			description:
				'Your movies, shows and music. Not backed up because it is usually large; keep your own copy.',
			backup: false,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Jellyfin',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			firstRunClaim: true,
			policy: {
				protocol: 'http',
				visibility: 'public',
				sendTimeoutSeconds: STREAM_TIMEOUT_SECONDS,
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
