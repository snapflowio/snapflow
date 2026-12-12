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

const WEB_PORT = 4533;

export const navidrome = defineTemplate({
	id: 'navidrome',
	version: {
		app: '0.65.0',
		upstream: 'https://github.com/navidrome/navidrome/releases/tag/v0.65.0',
	},
	image: {
		kind: 'upstream',
		reference:
			'deluan/navidrome:0.65.0@sha256:9e53a54af883627d7c4ca54a7a11c804e4b89844544eb715656fa93badce0ce4',
	},
	presentation: {
		name: 'Navidrome',
		tagline: 'Your music collection, streamed to any Subsonic client',
		description:
			'Navidrome is a lightweight music server with a modern web player. It streams your own music collection to the browser and to any Subsonic-compatible app on your phone or desktop, transcoding on the fly when needed.',
		category: 'media',
		tags: ['music', 'streaming', 'subsonic'],
		links: [
			{ label: 'Navidrome docs', url: 'https://www.navidrome.org/docs/' },
		],
		availability: 'published',
		instructions: [
			'Open the web address; the first account you create becomes the administrator.',
			'Navidrome has no upload page: copy your music onto the music volume, and it is scanned automatically.',
			'After that you can make the web address public so Subsonic apps can connect.',
		],
	},
	licences: [
		{
			id: 'navidrome',
			subject: 'application',
			name: 'GNU General Public License v3.0',
			spdx: 'GPL-3.0-only',
			url: 'https://github.com/navidrome/navidrome/blob/master/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 1 },
		memoryGiB: { minimum: 1, recommended: 1 },
		diskGiB: { minimum: 2, recommended: 2 },
		gpu: 'none',
	},
	inputs: [],
	runtime: {
		env: {
			ND_ENABLEINSIGHTSCOLLECTOR: { kind: 'literal', value: 'false' },
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/data',
			sizeGiB: { minimum: 1, default: 2, maximum: 50 },
			description: 'The database, playlists, play counts and the cache.',
			backup: true,
		},
		{
			name: 'music',
			mountPath: '/music',
			sizeGiB: { minimum: 5, default: 50, maximum: 2048 },
			description:
				'Your music library. It can be large, so it is not backed up.',
			backup: false,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Navidrome',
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
