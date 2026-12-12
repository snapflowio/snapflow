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

const WEB_PORT = 3000;
const ADMIN_USER = 'admin';

export const grafana = defineTemplate({
	id: 'grafana',
	version: {
		app: '13.4.0',
		upstream: 'https://github.com/grafana/grafana/releases/tag/v13.4.0',
	},
	image: {
		kind: 'upstream',
		reference:
			'grafana/grafana:13.4.0@sha256:0dcf4655bb133fe9f477dadc16c89b28d3da234b4598221ea693c391ac0d68b2',
	},
	presentation: {
		name: 'Grafana OSS',
		tagline: 'Dashboards and alerting for metrics, logs and traces',
		description:
			'Grafana OSS queries Prometheus, Loki, PostgreSQL, InfluxDB and dozens of other data sources and turns them into dashboards and alerts. Dashboards, users, plugins and the embedded SQLite database are kept and backed up.',
		category: 'monitoring',
		tags: ['dashboards', 'metrics', 'alerting'],
		links: [
			{
				label: 'Grafana docs',
				url: 'https://grafana.com/docs/grafana/latest/',
			},
		],
		availability: 'published',
		instructions: [
			'Sign in as admin with the password shown under credentials, then add your data sources.',
			'The password is only set on the first start; after you change it in Grafana, the one shown here no longer works.',
		],
	},
	licences: [
		{
			id: 'grafana',
			subject: 'application',
			name: 'GNU AGPL v3.0',
			spdx: 'AGPL-3.0-only',
			url: 'https://github.com/grafana/grafana/blob/main/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 2 },
		memoryGiB: { minimum: 1, recommended: 2 },
		diskGiB: { minimum: 2, recommended: 2 },
		gpu: 'none',
	},
	inputs: [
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
			kind: 'generated',
			name: 'secretKey',
			label: 'Data source encryption key',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 48,
			reveal: false,
		},
	],
	runtime: {
		env: {
			GF_SERVER_ROOT_URL: { kind: 'exposure', exposure: 'web', field: 'url' },
			GF_SERVER_DOMAIN: {
				kind: 'exposure',
				exposure: 'web',
				field: 'publicHost',
			},
			GF_SECURITY_ADMIN_USER: { kind: 'literal', value: ADMIN_USER },
			GF_SECURITY_ADMIN_PASSWORD: { kind: 'input', input: 'adminPassword' },
			GF_SECURITY_SECRET_KEY: { kind: 'input', input: 'secretKey' },
			GF_ANALYTICS_REPORTING_ENABLED: { kind: 'literal', value: 'false' },
		},
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/var/lib/grafana',
			sizeGiB: { minimum: 1, default: 5, maximum: 50 },
			description: 'The SQLite database, dashboards, plugins and alert state.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Grafana',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			policy: { protocol: 'http', visibility: 'public', streaming: true },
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
				path: '/api/health',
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
		{
			id: 'adminUser',
			label: 'Admin user',
			kind: 'text',
			value: { kind: 'literal', value: ADMIN_USER },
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
	upgrade: { dataCompatibility: 'same-major' },
});
