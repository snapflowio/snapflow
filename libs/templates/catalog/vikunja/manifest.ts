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

const WEB_PORT = 3456;
const VIKUNJA_BINARY = '/app/vikunja/vikunja';

export const vikunja = defineTemplate({
	id: 'vikunja',
	version: {
		app: '2.8.0',
		upstream: 'https://github.com/go-vikunja/vikunja/releases/tag/v2.8.0',
	},
	image: {
		kind: 'upstream',
		reference:
			'vikunja/vikunja:2.8.0@sha256:35d937baf3b5d5803bed6b9e11d007448b7b536df9e4346dc35551e1072636c3',
	},
	presentation: {
		name: 'Vikunja',
		tagline: 'To-do lists, kanban and Gantt for you and your team',
		description:
			'Vikunja organises tasks in projects with list, kanban, table and Gantt views, labels, reminders, sharing and CalDAV sync. Data is kept in SQLite on a backed-up volume together with task attachments.',
		category: 'productivity',
		tags: ['tasks', 'kanban', 'todo'],
		links: [{ label: 'Vikunja docs', url: 'https://vikunja.io/docs/' }],
		availability: 'published',
		instructions: [
			'Open the web address and register the first account.',
			'Turn off registration in the deployment settings once everyone who needs an account has one.',
			'After that you can make the web address public for sharing links and the mobile apps.',
		],
	},
	licences: [
		{
			id: 'vikunja',
			subject: 'application',
			name: 'GNU Affero General Public License v3.0 or later',
			spdx: 'AGPL-3.0-or-later',
			url: 'https://github.com/go-vikunja/vikunja/blob/main/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 1 },
		memoryGiB: { minimum: 1, recommended: 1 },
		diskGiB: { minimum: 2, recommended: 2 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'boolean',
			name: 'allowRegistration',
			label: 'Allow registration',
			description: 'Let new people create accounts on the sign-in page.',
			mutability: 'mutable',
			default: true,
		},
		{
			kind: 'generated',
			name: 'serviceSecret',
			label: 'Session signing secret',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 48,
			reveal: false,
		},
	],
	runtime: {
		env: {
			VIKUNJA_SERVICE_PUBLICURL: {
				kind: 'exposure',
				exposure: 'web',
				field: 'url',
			},
			VIKUNJA_SERVICE_SECRET: { kind: 'input', input: 'serviceSecret' },
			VIKUNJA_SERVICE_ENABLEREGISTRATION: {
				kind: 'switch',
				input: 'allowRegistration',
				whenTrue: 'true',
				whenFalse: 'false',
			},
			VIKUNJA_DATABASE_PATH: {
				kind: 'literal',
				value: '/app/vikunja/files/vikunja.db',
			},
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/app/vikunja/files',
			sizeGiB: { minimum: 1, default: 2, maximum: 100 },
			description: 'The SQLite database and task attachments.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Vikunja',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			firstRunClaim: true,
			policy: { protocol: 'http', visibility: 'protected' },
		},
	],
	workload: {
		stopSignal: 'SIGTERM',
		stopGracePeriodSeconds: 30,
		restartPolicy: { kind: 'on-failure' },
		readiness: {
			probe: { kind: 'exec', command: [VIKUNJA_BINARY, 'healthcheck'] },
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
