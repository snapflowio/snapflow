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

import { TEMPLATE_CONSOLE_INPUT } from '@snapflow/schemas/template/constants/template.constants';
import { defineTemplate } from '../../src/define-template.js';

const GAME_PORT = 8211;
const MAXIMUM_PLAYERS = 32;
const DEFAULT_PLAYERS = 16;
const RCON_CONFIG_FILE = '/home/steam/server/rcon.yaml';
const REST_CLI = 'rest-cli';
const REST_CLI_QUIET_FLAG = '--no-flush-log';
const STEAM_ONLY_CROSSPLAY = '(Steam)';
const ALL_CROSSPLAY_PLATFORMS = '(Steam,Xbox,PS5,Mac)';

const PALWORLD_LEGAL_NOTICE =
	'NOT AN OFFICIAL PALWORLD SERVICE. NOT APPROVED BY OR ASSOCIATED WITH POCKETPAIR, INC.';

const SERVER_TEXT_PATTERN = {
	source: '[^"\\n\\r]*',
	message: 'Use a single line without double quotes',
};

export const palworld = defineTemplate({
	id: 'palworld',
	version: {
		app: '2.8.1',
		upstream:
			'https://github.com/thijsvanloef/palworld-server-docker/releases/tag/2.8.1',
	},
	image: {
		kind: 'upstream',
		reference:
			'thijsvanloef/palworld-server-docker:v2.8.1@sha256:86fc7470949f6fcc931cb6443f61facc79bacc09e3f40d46e628d9e1ef6e56cd',
	},
	presentation: {
		name: 'Palworld',
		tagline: 'A password-protected Palworld dedicated server for friends',
		description:
			'A Palworld dedicated server. The server is installed anonymously through SteamCMD on first start and updated to the current Steam release on every start. The world lives on a backed-up volume and is saved before every backup and on stop. The server is not listed in the community server browser; players join by address.',
		category: 'game-server',
		tags: ['palworld', 'survival', 'co-op'],
		links: [
			{
				label: 'Server image documentation',
				url: 'https://palworld-server-docker.loef.dev/',
			},
		],
		availability: 'published',
		legalNotice: PALWORLD_LEGAL_NOTICE,
		instructions: [
			'The first start downloads several GB through SteamCMD, so it can take a while.',
			'In Palworld, choose Join Multiplayer Game and enter the address shown on the deployment.',
			'Use /AdminPassword with the admin password in the in-game chat for admin commands.',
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
			name: 'palworld-server-docker',
			spdx: 'MIT',
			url: 'https://github.com/thijsvanloef/palworld-server-docker/blob/main/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 4, recommended: 4 },
		memoryGiB: { minimum: 8, recommended: 16 },
		diskGiB: { minimum: 4, recommended: 4 },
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
			pattern: SERVER_TEXT_PATTERN,
			default: 'Snapflow Palworld',
		},
		{
			kind: 'text',
			name: 'description',
			label: 'Description',
			mutability: 'mutable',
			minLength: 0,
			maxLength: 200,
			pattern: SERVER_TEXT_PATTERN,
			default: '',
		},
		{
			kind: 'secret',
			name: 'password',
			label: 'Server password',
			description: 'Leave empty to let anyone with the address join.',
			mutability: 'mutable',
			minLength: 0,
			maxLength: 64,
			required: false,
			reveal: false,
		},
		{
			kind: 'number',
			name: 'maxPlayers',
			label: 'Maximum players',
			mutability: 'mutable',
			minimum: 1,
			maximum: MAXIMUM_PLAYERS,
			default: DEFAULT_PLAYERS,
		},
		{
			kind: 'boolean',
			name: 'pvp',
			label: 'Player versus player',
			mutability: 'mutable',
			default: false,
		},
		{
			kind: 'enum',
			name: 'deathPenalty',
			label: 'Death penalty',
			mutability: 'mutable',
			options: [
				{ value: 'None', label: 'Drop nothing' },
				{ value: 'Item', label: 'Drop items' },
				{ value: 'ItemAndEquipment', label: 'Drop items and equipment' },
				{ value: 'All', label: 'Drop items, equipment and Pals' },
			],
			default: 'Item',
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
			kind: 'boolean',
			name: 'communityListing',
			label: 'List in the community server browser',
			description:
				'Not available yet: listing advertises the machine address instead of the Snapflow edge.',
			mutability: 'mutable',
			default: false,
			locked: true,
		},
		{
			kind: 'boolean',
			name: 'consoleCrossplay',
			label: 'Xbox, PS5 and Mac crossplay',
			description:
				'Not available yet: crossplay may advertise the machine address.',
			mutability: 'mutable',
			default: false,
			locked: true,
		},
	],
	runtime: {
		env: {
			SERVER_NAME: { kind: 'input', input: 'serverName' },
			SERVER_DESCRIPTION: { kind: 'input', input: 'description' },
			SERVER_PASSWORD: { kind: 'input', input: 'password' },
			ADMIN_PASSWORD: { kind: 'input', input: 'adminPassword' },
			PLAYERS: { kind: 'input', input: 'maxPlayers' },
			IS_PVP: {
				kind: 'switch',
				input: 'pvp',
				whenTrue: 'True',
				whenFalse: 'False',
			},
			DEATH_PENALTY: { kind: 'input', input: 'deathPenalty' },
			PORT: { kind: 'literal', value: String(GAME_PORT) },
			COMMUNITY: {
				kind: 'switch',
				input: 'communityListing',
				whenTrue: 'true',
				whenFalse: 'false',
			},
			CROSSPLAY_PLATFORMS: {
				kind: 'switch',
				input: 'consoleCrossplay',
				whenTrue: ALL_CROSSPLAY_PLATFORMS,
				whenFalse: STEAM_ONLY_CROSSPLAY,
			},
			RCON_ENABLED: { kind: 'literal', value: 'true' },
			REST_API_ENABLED: { kind: 'literal', value: 'true' },
			UPDATE_ON_BOOT: { kind: 'literal', value: 'true' },
			BACKUP_ENABLED: { kind: 'literal', value: 'false' },
			MOD_ENABLED: { kind: 'literal', value: 'false' },
		},
	},
	volumes: [
		{
			name: 'palworld',
			mountPath: '/palworld',
			sizeGiB: { minimum: 10, default: 20, maximum: 200 },
			description:
				'The downloaded server, its SteamCMD cache and the world saves in Pal/Saved.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'game',
			label: 'Palworld',
			port: GAME_PORT,
			publish: 'always',
			primary: true,
			reservePort: true,
			policy: { protocol: 'udp' },
		},
	],
	workload: {
		stopSignal: 'SIGTERM',
		stopGracePeriodSeconds: 90,
		restartPolicy: { kind: 'on-failure' },
		save: {
			prepare: [{ kind: 'exec', command: [REST_CLI, 'save'] }],
			resume: [],
			timeoutSeconds: 60,
		},
		readiness: {
			probe: {
				kind: 'exec',
				command: [REST_CLI, 'info', REST_CLI_QUIET_FLAG],
			},
			startGraceSeconds: 1800,
			intervalSeconds: 10,
		},
		autoStop: 'never',
		console: {
			command: ['rcon-cli', '-c', RCON_CONFIG_FILE, TEMPLATE_CONSOLE_INPUT],
		},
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
		{
			id: 'adminPassword',
			label: 'Admin password',
			kind: 'credential',
			value: { kind: 'input', input: 'adminPassword' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'any' },
});
