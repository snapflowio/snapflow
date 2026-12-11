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

const GAME_PORT = 7777;

const SINGLE_LINE_PATTERN = {
	source: '[^\\n\\r]*',
	message: 'Use a single line',
};

export const terraria = defineTemplate({
	id: 'terraria',
	version: {
		app: '1.4.6.2',
		upstream: 'https://terraria.org/',
	},
	image: { kind: 'build' },
	presentation: {
		name: 'Terraria',
		tagline: 'A vanilla Terraria dedicated server',
		description:
			'The official Terraria dedicated server. The server is downloaded from terraria.org on first start and checked against a pinned checksum. The world is created on first start and lives on a backed-up volume; it is saved before every backup and on stop.',
		category: 'game-server',
		tags: ['terraria', 'sandbox-game', 'co-op'],
		links: [{ label: 'Terraria', url: 'https://terraria.org/' }],
		availability: 'published',
		instructions: [
			'In Terraria, choose Multiplayer, Join via IP, then enter the address and port shown on the deployment.',
			'World size and difficulty are fixed once the world exists.',
		],
	},
	licences: [
		{
			id: 'terrariaServer',
			subject: 'game-files',
			name: 'Terraria dedicated server (Re-Logic)',
			url: 'https://terraria.org/',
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
			default: 'snapflow',
		},
		{
			kind: 'enum',
			name: 'worldSize',
			label: 'World size',
			mutability: 'immutable',
			options: [
				{ value: '1', label: 'Small' },
				{ value: '2', label: 'Medium' },
				{ value: '3', label: 'Large' },
			],
			default: '2',
		},
		{
			kind: 'enum',
			name: 'difficulty',
			label: 'Difficulty',
			mutability: 'immutable',
			options: [
				{ value: '0', label: 'Classic' },
				{ value: '1', label: 'Expert' },
				{ value: '2', label: 'Master' },
				{ value: '3', label: 'Journey' },
			],
			default: '0',
		},
		{
			kind: 'number',
			name: 'maxPlayers',
			label: 'Maximum players',
			mutability: 'mutable',
			minimum: 1,
			maximum: 255,
			default: 8,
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
			kind: 'text',
			name: 'motd',
			label: 'Message of the day',
			mutability: 'mutable',
			minLength: 0,
			maxLength: 120,
			pattern: SINGLE_LINE_PATTERN,
			default: 'Welcome to a Snapflow Terraria server',
		},
	],
	runtime: {
		env: {
			TERRARIA_WORLD_NAME: { kind: 'input', input: 'worldName' },
			TERRARIA_WORLD_SIZE: { kind: 'input', input: 'worldSize' },
			TERRARIA_DIFFICULTY: { kind: 'input', input: 'difficulty' },
			TERRARIA_MAX_PLAYERS: { kind: 'input', input: 'maxPlayers' },
			TERRARIA_PASSWORD: { kind: 'input', input: 'password' },
			TERRARIA_MOTD: { kind: 'input', input: 'motd' },
			TERRARIA_PORT: { kind: 'literal', value: String(GAME_PORT) },
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/data',
			sizeGiB: { minimum: 1, default: 5, maximum: 50 },
			description: 'The world files, their backups and the ban list.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'game',
			label: 'Terraria',
			port: GAME_PORT,
			publish: 'always',
			primary: true,
			reservePort: true,
			policy: { protocol: 'tcp' },
		},
	],
	workload: {
		stopSignal: 'SIGTERM',
		stopGracePeriodSeconds: 60,
		restartPolicy: { kind: 'on-failure' },
		save: {
			prepare: [{ kind: 'exec', command: ['sf-console', 'save'] }],
			resume: [],
			timeoutSeconds: 30,
		},
		readiness: {
			probe: { kind: 'log', pattern: 'Server started' },
			startGraceSeconds: 900,
			intervalSeconds: 5,
		},
		autoStop: 'never',
		console: { command: ['sf-console', TEMPLATE_CONSOLE_INPUT] },
	},
	externalProbe: { kind: 'tcp-connect', exposure: 'game' },
	outputs: [
		{
			id: 'address',
			label: 'Server address',
			kind: 'address',
			value: { kind: 'exposure', exposure: 'game', field: 'publicHost' },
			copyable: true,
		},
		{
			id: 'port',
			label: 'Port',
			kind: 'text',
			value: { kind: 'exposure', exposure: 'game', field: 'publicPort' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'any' },
});
