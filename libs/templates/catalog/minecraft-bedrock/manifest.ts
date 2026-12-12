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

const SERVER_PORT = 19132;
const PORT_BLOCK = 'nethernet';
const DATA_DIRECTORY = '/data';
const IDENTITY_KEY_DIRECTORY = `${DATA_DIRECTORY}/keys`;
const IDENTITY_KEY_FILE = `${IDENTITY_KEY_DIRECTORY}/server_identity_key.pem`;
const PROPERTY_DEFINITIONS_FILE = '/etc/bds-property-definitions.json';
const PUBLIC_IP_PROPERTY = 'server-public-ip';
const PUBLIC_IP_ENV = 'SERVER_PUBLIC_IP';
const IMAGE_ENTRYPOINT = '/opt/demoter-entry.sh';
const JOIN_PATH = '/v1/join';
const JOIN_STATUS = 200;

const PREPARE_AND_START_SCRIPT = [
	'set -eu',
	`jq '.["${PUBLIC_IP_PROPERTY}"] = {"env": "${PUBLIC_IP_ENV}"}' ${PROPERTY_DEFINITIONS_FILE} > ${PROPERTY_DEFINITIONS_FILE}.next`,
	`mv ${PROPERTY_DEFINITIONS_FILE}.next ${PROPERTY_DEFINITIONS_FILE}`,
	`mkdir -p ${IDENTITY_KEY_DIRECTORY}`,
	`[ -f ${IDENTITY_KEY_FILE} ] || (umask 077 && openssl ecparam -name secp384r1 -genkey -noout -out ${IDENTITY_KEY_FILE})`,
	`chown -R --reference=${DATA_DIRECTORY} ${IDENTITY_KEY_DIRECTORY}`,
	`exec ${IMAGE_ENTRYPOINT}`,
].join('\n');

export const minecraftBedrock = defineTemplate({
	id: 'minecraft-bedrock',
	version: {
		app: '2026.12.0',
		upstream:
			'https://github.com/itzg/docker-minecraft-bedrock-server/releases/tag/2026.12.0',
	},
	image: {
		kind: 'upstream',
		reference:
			'itzg/minecraft-bedrock-server:2026.12.0@sha256:3dedf71ad74825736d20b6ee351f21546f6cd7fac1241a64e75bc1f54f058046',
	},
	presentation: {
		name: 'Minecraft Bedrock Edition',
		tagline: 'A Bedrock Dedicated Server for phones, consoles and Windows',
		description:
			'The official Bedrock Dedicated Server. The server software is downloaded from Mojang on start and moves to the newest release on restart. Players join over NetherNet, which uses one TCP and one UDP port with the same public number, so they connect with the address and port shown on the deployment. The world and the server identity live on a backed-up volume.',
		category: 'game-server',
		tags: ['minecraft', 'bedrock-edition', 'crossplay', 'sandbox-game'],
		links: [
			{
				label: 'Server image documentation',
				url: 'https://github.com/itzg/docker-minecraft-bedrock-server',
			},
		],
		availability: 'published',
		legalNotice: MINECRAFT_LEGAL_NOTICE,
		instructions: [
			'In Minecraft, open Play, then Servers, choose Add Server and enter the address and port shown on the deployment.',
			'On their first join, players are asked once to trust the server. The server keeps its identity across restarts and backups, so the prompt does not come back.',
			'Consoles cannot add servers by address. A helper such as BedrockConnect can get console players in, but console support is best effort.',
			'Add gamertags to the allow list to keep strangers out.',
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
					'I accept the Minecraft End User License Agreement and the Microsoft Privacy Statement. The Bedrock Dedicated Server is downloaded from Mojang by my deployment.',
				revision: '2026-12-10',
			},
		},
		{
			id: 'serverImage',
			subject: 'image',
			name: 'itzg/minecraft-bedrock-server',
			spdx: 'MIT',
			url: 'https://github.com/itzg/docker-minecraft-bedrock-server/blob/master/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 2 },
		memoryGiB: { minimum: 2, recommended: 4 },
		diskGiB: { minimum: 2, recommended: 4 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'enum',
			name: 'gameMode',
			label: 'Game mode',
			mutability: 'mutable',
			options: [
				{ value: 'survival', label: 'Survival' },
				{ value: 'creative', label: 'Creative' },
				{ value: 'adventure', label: 'Adventure' },
			],
			default: 'survival',
		},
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
			kind: 'number',
			name: 'maxPlayers',
			label: 'Maximum players',
			mutability: 'mutable',
			minimum: 1,
			maximum: 30,
			default: 10,
		},
		{
			kind: 'boolean',
			name: 'allowList',
			label: 'Only allow listed players',
			description:
				'Turned on automatically when gamertags are listed below. With an empty list nobody can join.',
			mutability: 'mutable',
			default: false,
		},
		{
			kind: 'text',
			name: 'allowListUsers',
			label: 'Allowed gamertags',
			description: 'Xbox gamertags allowed to join, separated by commas.',
			mutability: 'mutable',
			minLength: 0,
			maxLength: 1024,
			pattern: {
				source: '[A-Za-z0-9 ,#]*',
				message: 'List Xbox gamertags separated by commas',
			},
			default: '',
		},
		{
			kind: 'text',
			name: 'serverName',
			label: 'Server name',
			mutability: 'mutable',
			minLength: 1,
			maxLength: 64,
			pattern: {
				source: '[^;\\n\\r\\\\]+',
				message: 'Use a single line without semicolons or backslashes',
			},
			default: 'Snapflow Bedrock server',
		},
		{
			kind: 'text',
			name: 'levelName',
			label: 'World name',
			mutability: 'immutable',
			minLength: 1,
			maxLength: 48,
			pattern: {
				source: '[A-Za-z0-9 _-]+',
				message: 'Use letters, digits, spaces, dashes and underscores',
			},
			default: 'world',
		},
		{
			kind: 'text',
			name: 'seed',
			label: 'World seed',
			description: 'Leave empty for a random world.',
			mutability: 'immutable',
			minLength: 0,
			maxLength: 20,
			pattern: {
				source: '-?[0-9]*',
				message: 'Use a whole number',
			},
			default: '',
		},
	],
	runtime: {
		env: {
			EULA: { kind: 'licence', licence: 'minecraftEula', value: 'TRUE' },
			VERSION: { kind: 'literal', value: 'LATEST' },
			SERVER_PORT: { kind: 'literal', value: String(SERVER_PORT) },
			SERVER_UDP_PORTS: {
				kind: 'concat',
				parts: [
					{ kind: 'exposure', exposure: 'gameplay', field: 'publicPort' },
					{ kind: 'literal', value: `:${SERVER_PORT}` },
				],
			},
			[PUBLIC_IP_ENV]: { kind: 'platform', value: 'edge.publicIPv4' },
			ENABLE_LAN_VISIBILITY: { kind: 'literal', value: 'false' },
			GAMEMODE: { kind: 'input', input: 'gameMode' },
			DIFFICULTY: { kind: 'input', input: 'difficulty' },
			MAX_PLAYERS: { kind: 'input', input: 'maxPlayers' },
			ALLOW_LIST: {
				kind: 'switch',
				input: 'allowList',
				whenTrue: 'true',
				whenFalse: 'false',
			},
			ALLOW_LIST_USERS: { kind: 'input', input: 'allowListUsers' },
			SERVER_NAME: { kind: 'input', input: 'serverName' },
			LEVEL_NAME: { kind: 'input', input: 'levelName' },
			LEVEL_SEED: { kind: 'input', input: 'seed' },
		},
		command: [
			{ kind: 'literal', value: 'bash' },
			{ kind: 'literal', value: '-c' },
			{ kind: 'literal', value: PREPARE_AND_START_SCRIPT },
		],
	},
	volumes: [
		{
			name: 'data',
			mountPath: DATA_DIRECTORY,
			sizeGiB: { minimum: 2, default: 5, maximum: 100 },
			description:
				'The worlds, server settings, allow list, permissions, the server identity key and the downloaded server software.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'signaling',
			label: 'Minecraft Bedrock',
			port: SERVER_PORT,
			publish: 'always',
			primary: true,
			reservePort: true,
			portBlock: { group: PORT_BLOCK, offset: 0 },
			policy: { protocol: 'tcp' },
		},
		{
			name: 'gameplay',
			label: 'Minecraft Bedrock gameplay',
			port: SERVER_PORT,
			publish: 'always',
			reservePort: true,
			portBlock: { group: PORT_BLOCK, offset: 0 },
			policy: { protocol: 'udp' },
		},
	],
	workload: {
		stopSignal: 'SIGTERM',
		stopGracePeriodSeconds: 60,
		restartPolicy: { kind: 'on-failure' },
		save: {
			prepare: [{ kind: 'exec', command: ['send-command', 'save hold'] }],
			resume: [{ kind: 'exec', command: ['send-command', 'save resume'] }],
			timeoutSeconds: 30,
		},
		readiness: {
			probe: {
				kind: 'http',
				port: SERVER_PORT,
				path: JOIN_PATH,
				expectStatus: JOIN_STATUS,
			},
			startGraceSeconds: 600,
			intervalSeconds: 5,
		},
		autoStop: 'never',
		console: { command: ['send-command', TEMPLATE_CONSOLE_INPUT] },
	},
	externalProbe: {
		kind: 'http',
		exposure: 'signaling',
		path: JOIN_PATH,
		expectStatus: JOIN_STATUS,
	},
	outputs: [
		{
			id: 'address',
			label: 'Server address',
			kind: 'address',
			value: { kind: 'exposure', exposure: 'signaling', field: 'publicHost' },
			copyable: true,
		},
		{
			id: 'port',
			label: 'Port',
			kind: 'text',
			value: { kind: 'exposure', exposure: 'signaling', field: 'publicPort' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'any' },
});
