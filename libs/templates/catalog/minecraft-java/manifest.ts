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
import { MINECRAFT_LEGAL_NOTICE } from '../../src/templates.constants.js';

const GAME_PORT = 25565;
const RCON_PORT = 25575;
const HEAP_MEMORY_FRACTION = 0.75;

const PLAYER_LIST_PATTERN = {
	source: '[A-Za-z0-9_, -]*',
	message: 'List Java Edition player names or UUIDs separated by commas',
};

export const minecraftJava = defineTemplate({
	id: 'minecraft-java',
	version: {
		app: '2026.12.0',
		upstream:
			'https://github.com/itzg/docker-minecraft-server/releases/tag/2026.12.0',
	},
	image: {
		kind: 'upstream',
		reference:
			'itzg/minecraft-server:2026.12.0@sha256:a24eddcd8030a3d1debf24ab0a569203838481abf77bcf8225c9ee4254b066b1',
	},
	presentation: {
		name: 'Minecraft Java Edition',
		tagline: 'A vanilla Minecraft Java Edition server on a fixed address',
		description:
			'A vanilla Minecraft Java Edition server. The server software is downloaded from Mojang on start and moves to the newest release on restart. The world lives on a backed-up volume and is flushed to disk before every backup.',
		category: 'game-server',
		tags: ['minecraft', 'java-edition', 'sandbox-game'],
		links: [
			{
				label: 'Server image documentation',
				url: 'https://docker-minecraft-server.readthedocs.io/',
			},
			{
				label: 'Server properties',
				url: 'https://minecraft.wiki/w/Server.properties',
			},
		],
		availability: 'published',
		legalNotice: MINECRAFT_LEGAL_NOTICE,
		instructions: [
			'In Minecraft, open Multiplayer, choose Add Server and enter the address shown on the deployment.',
			'List your player name under operators to run admin commands in game.',
			'Set a whitelist to keep strangers out of a public server.',
		],
	},
	licences: [
		{
			id: 'minecraftEula',
			subject: 'game-files',
			name: 'Minecraft End User License Agreement',
			url: 'https://www.minecraft.net/en-us/eula',
			acceptance: {
				required: true,
				statement:
					'I accept the Minecraft End User License Agreement. The server software is downloaded from Mojang by my deployment.',
				revision: '2026-12-10',
			},
		},
		{
			id: 'serverImage',
			subject: 'image',
			name: 'itzg/minecraft-server',
			spdx: 'Apache-2.0',
			url: 'https://github.com/itzg/docker-minecraft-server/blob/master/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 2, recommended: 4 },
		memoryGiB: { minimum: 3, recommended: 6 },
		diskGiB: { minimum: 4, recommended: 8 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'enum',
			name: 'difficulty',
			label: 'Difficulty',
			mutability: 'mutable',
			options: [
				{ value: 'peaceful', label: 'Peaceful' },
				{ value: 'easy', label: 'Easy' },
				{ value: 'normal', label: 'Normal' },
				{ value: 'hard', label: 'Hard' },
			],
			default: 'easy',
		},
		{
			kind: 'enum',
			name: 'gameMode',
			label: 'Game mode',
			mutability: 'mutable',
			options: [
				{ value: 'survival', label: 'Survival' },
				{ value: 'creative', label: 'Creative' },
				{ value: 'adventure', label: 'Adventure' },
				{ value: 'spectator', label: 'Spectator' },
			],
			default: 'survival',
		},
		{
			kind: 'number',
			name: 'maxPlayers',
			label: 'Maximum players',
			mutability: 'mutable',
			minimum: 1,
			maximum: 100,
			default: 20,
		},
		{
			kind: 'text',
			name: 'motd',
			label: 'Message of the day',
			description: 'Shown under the server name in the server list.',
			mutability: 'mutable',
			minLength: 0,
			maxLength: 59,
			pattern: {
				source: '[^\\n\\r\\\\]*',
				message: 'Use a single line without backslashes',
			},
			default: 'A Minecraft server on Snapflow',
		},
		{
			kind: 'text',
			name: 'whitelist',
			label: 'Whitelist',
			description:
				'Player names allowed to join, separated by commas. Leave empty to let everyone join.',
			mutability: 'mutable',
			minLength: 0,
			maxLength: 1024,
			pattern: PLAYER_LIST_PATTERN,
			default: '',
		},
		{
			kind: 'text',
			name: 'operators',
			label: 'Operators',
			description: 'Player names with admin rights, separated by commas.',
			mutability: 'mutable',
			minLength: 0,
			maxLength: 1024,
			pattern: PLAYER_LIST_PATTERN,
			default: '',
		},
		{
			kind: 'text',
			name: 'seed',
			label: 'World seed',
			description: 'Leave empty for a random world.',
			mutability: 'immutable',
			minLength: 0,
			maxLength: 64,
			pattern: {
				source: '[A-Za-z0-9_-]*',
				message: 'Use letters, digits, dashes and underscores',
			},
			default: '',
		},
		{
			kind: 'boolean',
			name: 'onlineMode',
			label: 'Verify player accounts',
			description:
				'Only players with a Minecraft account signed in to Mojang can join. Turn off only behind your own proxy.',
			mutability: 'mutable',
			advanced: true,
			default: true,
		},
		{
			kind: 'generated',
			name: 'rconPassword',
			label: 'RCON password',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 32,
			reveal: false,
		},
	],
	runtime: {
		env: {
			EULA: { kind: 'licence', licence: 'minecraftEula', value: 'TRUE' },
			TYPE: { kind: 'literal', value: 'VANILLA' },
			VERSION: { kind: 'literal', value: 'LATEST' },
			MEMORY: {
				kind: 'memory',
				fraction: HEAP_MEMORY_FRACTION,
				unit: 'MiB',
				suffix: 'M',
			},
			DIFFICULTY: { kind: 'input', input: 'difficulty' },
			MODE: { kind: 'input', input: 'gameMode' },
			MAX_PLAYERS: { kind: 'input', input: 'maxPlayers' },
			MOTD: { kind: 'input', input: 'motd' },
			WHITELIST: { kind: 'input', input: 'whitelist' },
			OPS: { kind: 'input', input: 'operators' },
			SEED: { kind: 'input', input: 'seed' },
			ONLINE_MODE: {
				kind: 'switch',
				input: 'onlineMode',
				whenTrue: 'TRUE',
				whenFalse: 'FALSE',
			},
			SERVER_PORT: { kind: 'literal', value: String(GAME_PORT) },
			RCON_PORT: { kind: 'literal', value: String(RCON_PORT) },
			RCON_PASSWORD: { kind: 'input', input: 'rconPassword' },
			ENABLE_AUTOPAUSE: { kind: 'literal', value: 'FALSE' },
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/data',
			sizeGiB: { minimum: 5, default: 10, maximum: 200 },
			description:
				'The world, server settings, player lists and the downloaded server software.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'game',
			label: 'Minecraft',
			port: GAME_PORT,
			publish: 'always',
			primary: true,
			reservePort: true,
			policy: { protocol: 'tcp' },
		},
		{
			name: 'rcon',
			label: 'RCON',
			port: RCON_PORT,
			publish: 'never',
			policy: { protocol: 'tcp' },
		},
	],
	workload: {
		stopSignal: 'SIGTERM',
		stopGracePeriodSeconds: 90,
		restartPolicy: { kind: 'on-failure' },
		save: {
			prepare: [
				{ kind: 'exec', command: ['rcon-cli', 'save-off'] },
				{ kind: 'exec', command: ['rcon-cli', 'save-all', 'flush'] },
			],
			resume: [{ kind: 'exec', command: ['rcon-cli', 'save-on'] }],
			timeoutSeconds: 60,
		},
		readiness: {
			probe: { kind: 'exec', command: ['mc-health'] },
			startGraceSeconds: 600,
			intervalSeconds: 10,
		},
		autoStop: 'never',
		console: { command: ['rcon-cli', TEMPLATE_CONSOLE_INPUT] },
	},
	externalProbe: { kind: 'tcp-connect', exposure: 'game' },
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
