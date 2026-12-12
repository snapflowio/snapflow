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

const GAME_PORT = 2456;
const QUERY_PORT = GAME_PORT + 1;
const PORT_BLOCK = 'server';

export const valheim = defineTemplate({
	id: 'valheim',
	version: {
		app: '1.4.1',
		upstream:
			'https://github.com/community-valheim-tools/valheim-server-docker/releases/tag/v1.4.1',
	},
	image: {
		kind: 'upstream',
		reference:
			'ghcr.io/community-valheim-tools/valheim-server:1.4.1@sha256:f34d67ba8023e343b10ffda0144759a8c8d986f276510460315a01051bed8a6d',
	},
	presentation: {
		name: 'Valheim',
		tagline: 'A password-protected Valheim dedicated server',
		description:
			'A Valheim dedicated server. The server is installed anonymously through SteamCMD on first start and updated to the current Steam release on every start. The world and admin lists live on a backed-up volume. The server is not listed in the public server browser; players join by address.',
		category: 'game-server',
		tags: ['valheim', 'survival', 'co-op'],
		links: [
			{
				label: 'Server image documentation',
				url: 'https://github.com/community-valheim-tools/valheim-server-docker',
			},
		],
		availability: 'published',
		instructions: [
			'The first start downloads about 1 GB through SteamCMD, so it can take several minutes.',
			'In Valheim, choose Join Game, then Add Server, and enter the address shown on the deployment.',
			'Players need the server password. Add SteamID64 numbers to /config/adminlist.txt for admin rights.',
		],
	},
	licences: [
		{
			id: 'steamSubscriberAgreement',
			subject: 'game-files',
			name: 'Steam Subscriber Agreement',
			url: 'https://store.steampowered.com/subscriber_agreement/',
			acceptance: { required: false },
		},
		{
			id: 'serverImage',
			subject: 'image',
			name: 'valheim-server-docker',
			spdx: 'Apache-2.0',
			url: 'https://github.com/community-valheim-tools/valheim-server-docker/blob/main/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 2, recommended: 4 },
		memoryGiB: { minimum: 4, recommended: 8 },
		diskGiB: { minimum: 4, recommended: 8 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'text',
			name: 'serverName',
			label: 'Server name',
			mutability: 'mutable',
			minLength: 1,
			maxLength: 64,
			pattern: {
				source: '[A-Za-z0-9 _.-]+',
				message: 'Use letters, digits, spaces, dots, dashes and underscores',
			},
			default: 'Snapflow Valheim',
		},
		{
			kind: 'text',
			name: 'worldName',
			label: 'World name',
			mutability: 'immutable',
			minLength: 1,
			maxLength: 48,
			pattern: {
				source: '[A-Za-z0-9_-]+',
				message: 'Use letters, digits, dashes and underscores',
			},
			default: 'Dedicated',
		},
		{
			kind: 'secret',
			name: 'password',
			label: 'Server password',
			description:
				'At least 5 characters. It must not appear inside the server name.',
			mutability: 'mutable',
			minLength: 5,
			maxLength: 64,
			required: true,
			reveal: false,
		},
		{
			kind: 'boolean',
			name: 'publicListing',
			label: 'List in the server browser',
			description:
				'Not available yet: listing advertises the machine address instead of the Snapflow edge.',
			mutability: 'mutable',
			default: false,
			locked: true,
		},
		{
			kind: 'boolean',
			name: 'crossplay',
			label: 'Crossplay',
			description:
				'Not available yet: crossplay relays through PlayFab with the machine address.',
			mutability: 'mutable',
			default: false,
			locked: true,
		},
	],
	runtime: {
		env: {
			SERVER_NAME: { kind: 'input', input: 'serverName' },
			WORLD_NAME: { kind: 'input', input: 'worldName' },
			SERVER_PASS: { kind: 'input', input: 'password' },
			SERVER_PORT: { kind: 'literal', value: String(GAME_PORT) },
			SERVER_PUBLIC: {
				kind: 'switch',
				input: 'publicListing',
				whenTrue: 'true',
				whenFalse: 'false',
			},
			CROSSPLAY: {
				kind: 'switch',
				input: 'crossplay',
				whenTrue: 'true',
				whenFalse: 'false',
			},
			UPDATE_CRON: { kind: 'literal', value: '' },
		},
	},
	volumes: [
		{
			name: 'config',
			mountPath: '/config',
			sizeGiB: { minimum: 1, default: 5, maximum: 100 },
			description:
				'The worlds, the image world backups and the admin, ban and permitted lists.',
			backup: true,
		},
		{
			name: 'server',
			mountPath: '/opt/valheim',
			sizeGiB: { minimum: 8, default: 10, maximum: 50 },
			description:
				'The downloaded server and its SteamCMD cache. It is downloaded again if lost, so it is not backed up.',
			backup: false,
		},
	],
	exposures: [
		{
			name: 'game',
			label: 'Valheim',
			port: GAME_PORT,
			publish: 'always',
			primary: true,
			reservePort: true,
			portBlock: { group: PORT_BLOCK, offset: 0 },
			policy: { protocol: 'udp' },
		},
		{
			name: 'query',
			label: 'Valheim query',
			port: QUERY_PORT,
			publish: 'always',
			reservePort: true,
			portBlock: { group: PORT_BLOCK, offset: QUERY_PORT - GAME_PORT },
			policy: { protocol: 'udp' },
		},
	],
	workload: {
		stopSignal: 'SIGINT',
		stopGracePeriodSeconds: 120,
		restartPolicy: { kind: 'on-failure' },
		readiness: {
			probe: { kind: 'log', pattern: 'Opened Steam server' },
			startGraceSeconds: 900,
			intervalSeconds: 10,
		},
		autoStop: 'never',
	},
	externalProbe: { kind: 'route-active' },
	outputs: [
		{
			id: 'address',
			label: 'Server address',
			kind: 'address',
			value: {
				kind: 'concat',
				parts: [
					{ kind: 'exposure', exposure: 'game', field: 'publicHost' },
					{ kind: 'literal', value: ':' },
					{ kind: 'exposure', exposure: 'game', field: 'publicPort' },
				],
			},
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'any' },
});
