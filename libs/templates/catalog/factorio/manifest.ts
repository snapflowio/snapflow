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

const GAME_PORT = 34197;
const RCON_PORT = 27015;

const SINGLE_LINE_PATTERN = {
	source: '[^\\n\\r]*',
	message: 'Use a single line',
};

export const factorio = defineTemplate({
	id: 'factorio',
	version: {
		app: '2.1.25',
		upstream: 'https://www.factorio.com/download/archive/2.1.25',
	},
	image: { kind: 'build' },
	presentation: {
		name: 'Factorio',
		tagline: 'A Factorio headless server for your factory',
		description:
			'The official Factorio headless server. It is downloaded from factorio.com on first start and checked against a pinned checksum. A new map is created on first start; saves live on a backed-up volume and are written before every backup and on stop. The server is not listed publicly; players join by address.',
		category: 'game-server',
		tags: ['factorio', 'automation-game', 'co-op'],
		links: [
			{
				label: 'Multiplayer guide',
				url: 'https://wiki.factorio.com/Multiplayer',
			},
		],
		availability: 'published',
		instructions: [
			'In Factorio, choose Multiplayer, Connect to address, then enter the address shown on the deployment.',
			'The map preset and seed are fixed once the map exists.',
			'Mods go into the mods folder on the data volume.',
		],
	},
	licences: [
		{
			id: 'factorioTerms',
			subject: 'game-files',
			name: 'Factorio Terms of Service',
			url: 'https://www.factorio.com/terms-of-service',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 2, recommended: 4 },
		memoryGiB: { minimum: 2, recommended: 4 },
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
			pattern: SINGLE_LINE_PATTERN,
			default: 'Snapflow Factorio',
		},
		{
			kind: 'text',
			name: 'description',
			label: 'Description',
			mutability: 'mutable',
			minLength: 0,
			maxLength: 200,
			pattern: SINGLE_LINE_PATTERN,
			default: '',
		},
		{
			kind: 'secret',
			name: 'gamePassword',
			label: 'Game password',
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
			description: '0 means unlimited.',
			mutability: 'mutable',
			minimum: 0,
			maximum: 255,
			default: 0,
		},
		{
			kind: 'number',
			name: 'autosaveMinutes',
			label: 'Autosave interval (minutes)',
			mutability: 'mutable',
			minimum: 1,
			maximum: 60,
			default: 10,
		},
		{
			kind: 'enum',
			name: 'mapPreset',
			label: 'Map preset',
			mutability: 'immutable',
			options: [
				{ value: 'default', label: 'Default' },
				{ value: 'rich-resources', label: 'Rich resources' },
				{ value: 'marathon', label: 'Marathon' },
				{ value: 'death-world', label: 'Death world' },
				{ value: 'death-world-marathon', label: 'Death world marathon' },
				{ value: 'rail-world', label: 'Rail world' },
				{ value: 'ribbon-world', label: 'Ribbon world' },
				{ value: 'island', label: 'Island' },
			],
			default: 'default',
		},
		{
			kind: 'text',
			name: 'mapSeed',
			label: 'Map seed',
			description: 'Leave empty for a random map.',
			mutability: 'immutable',
			minLength: 0,
			maxLength: 10,
			pattern: {
				source: '[0-9]*',
				message: 'Use a whole number from 0 to 4294967295',
			},
			default: '',
		},
		{
			kind: 'boolean',
			name: 'publicListing',
			label: 'List on the public server browser',
			description:
				'Not available yet: public listing advertises the machine address instead of the Snapflow edge.',
			mutability: 'mutable',
			default: false,
			locked: true,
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
			FACTORIO_SERVER_NAME: { kind: 'input', input: 'serverName' },
			FACTORIO_SERVER_DESCRIPTION: { kind: 'input', input: 'description' },
			FACTORIO_GAME_PASSWORD: { kind: 'input', input: 'gamePassword' },
			FACTORIO_MAX_PLAYERS: { kind: 'input', input: 'maxPlayers' },
			FACTORIO_AUTOSAVE_INTERVAL_MINUTES: {
				kind: 'input',
				input: 'autosaveMinutes',
			},
			FACTORIO_MAP_PRESET: { kind: 'input', input: 'mapPreset' },
			FACTORIO_MAP_SEED: { kind: 'input', input: 'mapSeed' },
			FACTORIO_PUBLIC_LISTING: {
				kind: 'switch',
				input: 'publicListing',
				whenTrue: 'true',
				whenFalse: 'false',
			},
			FACTORIO_PORT: { kind: 'literal', value: String(GAME_PORT) },
			RCON_PORT: { kind: 'literal', value: String(RCON_PORT) },
			RCON_PASSWORD: { kind: 'input', input: 'rconPassword' },
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/factorio',
			sizeGiB: { minimum: 1, default: 5, maximum: 100 },
			description: 'Saves, mods, scenarios and the server identity.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'game',
			label: 'Factorio',
			port: GAME_PORT,
			publish: 'always',
			primary: true,
			reservePort: true,
			policy: { protocol: 'udp' },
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
		stopGracePeriodSeconds: 60,
		restartPolicy: { kind: 'on-failure' },
		save: {
			prepare: [{ kind: 'exec', command: ['rcon-cli', '/server-save'] }],
			resume: [],
			timeoutSeconds: 30,
		},
		readiness: {
			probe: { kind: 'log', pattern: 'Starting RCON interface' },
			startGraceSeconds: 600,
			intervalSeconds: 5,
		},
		autoStop: 'never',
		console: { command: ['rcon-cli', TEMPLATE_CONSOLE_INPUT] },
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
	upgrade: { dataCompatibility: 'same-major' },
});
