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

const WEB_PORT = 8000;
const DEFAULT_SMTP_PORT = 587;
const MAXIMUM_PORT = 65_535;

const EMAIL_PATTERN = {
	source: '[^@\\s]+@[^@\\s]+\\.[^@\\s]+',
	message: 'Use an email address',
};

const SINGLE_LINE_PATTERN = {
	source: '[^\\n\\r]*',
	message: 'Use a single line',
};

const START_SCRIPT = [
	'./manage.py migrate --no-input',
	'./manage.py shell --command="import os, sys; from django.contrib.auth.models import User; sys.exit(0 if User.objects.filter(email=os.environ[\'HC_SUPERUSER_EMAIL\'].lower()).exists() else 1)" || ./manage.py createsuperuser --email="$HC_SUPERUSER_EMAIL" --password="$HC_SUPERUSER_PASSWORD"',
	'exec ./run.sh',
].join(' && ');

export const healthchecks = defineTemplate({
	id: 'healthchecks',
	version: {
		app: '5.0.3',
		upstream:
			'https://github.com/healthchecks/healthchecks/releases/tag/v5.0.3',
	},
	image: {
		kind: 'upstream',
		reference:
			'healthchecks/healthchecks:v5.0.3@sha256:5eb96eb72dc63ac24743f1c0fc4469931155329e05c9781a0809320de0ae479c',
	},
	presentation: {
		name: 'Healthchecks (self-hosted)',
		tagline: 'Cron job and heartbeat monitoring with alerts',
		description:
			'Healthchecks listens for pings from your cron jobs, backups and scheduled tasks, and alerts you when one is late or fails. Alerts go to email, webhooks, ntfy, Slack, Discord, Telegram and many more. An administrator account is created on first start.',
		category: 'monitoring',
		tags: ['cron', 'heartbeat', 'alerts'],
		links: [
			{
				label: 'Self-hosting guide',
				url: 'https://healthchecks.io/docs/self_hosted/',
			},
		],
		availability: 'published',
		instructions: [
			'Sign in at the web address with the administrator email and the password shown under credentials.',
			'Cron jobs ping the URLs shown on each check, so the web address is public.',
			'Without the optional SMTP settings, email alerts and password reset do not work; use ntfy, webhook or chat integrations instead.',
		],
	},
	licences: [
		{
			id: 'healthchecks',
			subject: 'application',
			name: 'BSD 3-Clause License',
			spdx: 'BSD-3-Clause',
			url: 'https://github.com/healthchecks/healthchecks/blob/master/LICENSE',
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
			kind: 'text',
			name: 'adminEmail',
			label: 'Administrator email',
			description: 'You sign in with this address.',
			mutability: 'immutable',
			minLength: 3,
			maxLength: 254,
			pattern: EMAIL_PATTERN,
			default: 'admin@example.com',
		},
		{
			kind: 'generated',
			name: 'adminPassword',
			label: 'Administrator password',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 24,
			reveal: true,
		},
		{
			kind: 'generated',
			name: 'secretKey',
			label: 'Secret key',
			mutability: 'immutable',
			alphabet: 'base64url',
			length: 64,
			reveal: false,
		},
		{
			kind: 'boolean',
			name: 'openRegistration',
			label: 'Open registration',
			description: 'Let anyone with the address create an account.',
			mutability: 'mutable',
			default: false,
		},
		{
			kind: 'text',
			name: 'smtpHost',
			label: 'SMTP host',
			description: 'Leave empty to send no email.',
			mutability: 'mutable',
			advanced: true,
			minLength: 0,
			maxLength: 253,
			pattern: SINGLE_LINE_PATTERN,
			default: '',
		},
		{
			kind: 'number',
			name: 'smtpPort',
			label: 'SMTP port',
			description: 'The server must support STARTTLS.',
			mutability: 'mutable',
			advanced: true,
			minimum: 1,
			maximum: MAXIMUM_PORT,
			default: DEFAULT_SMTP_PORT,
		},
		{
			kind: 'text',
			name: 'smtpUser',
			label: 'SMTP user',
			mutability: 'mutable',
			advanced: true,
			minLength: 0,
			maxLength: 254,
			pattern: SINGLE_LINE_PATTERN,
			default: '',
		},
		{
			kind: 'secret',
			name: 'smtpPassword',
			label: 'SMTP password',
			mutability: 'mutable',
			advanced: true,
			minLength: 0,
			maxLength: 256,
			required: false,
			reveal: false,
		},
		{
			kind: 'text',
			name: 'fromEmail',
			label: 'Sender address',
			mutability: 'mutable',
			advanced: true,
			minLength: 3,
			maxLength: 254,
			pattern: EMAIL_PATTERN,
			default: 'healthchecks@example.com',
		},
	],
	runtime: {
		env: {
			DB: { kind: 'literal', value: 'sqlite' },
			DB_NAME: { kind: 'literal', value: '/data/hc.sqlite' },
			DEBUG: { kind: 'literal', value: 'False' },
			SECRET_KEY: { kind: 'input', input: 'secretKey' },
			SITE_ROOT: { kind: 'exposure', exposure: 'web', field: 'url' },
			REGISTRATION_OPEN: {
				kind: 'switch',
				input: 'openRegistration',
				whenTrue: 'True',
				whenFalse: 'False',
			},
			HC_SUPERUSER_EMAIL: { kind: 'input', input: 'adminEmail' },
			HC_SUPERUSER_PASSWORD: { kind: 'input', input: 'adminPassword' },
			EMAIL_HOST: { kind: 'input', input: 'smtpHost' },
			EMAIL_PORT: { kind: 'input', input: 'smtpPort' },
			EMAIL_HOST_USER: { kind: 'input', input: 'smtpUser' },
			EMAIL_HOST_PASSWORD: { kind: 'input', input: 'smtpPassword' },
			DEFAULT_FROM_EMAIL: { kind: 'input', input: 'fromEmail' },
		},
		command: [
			{ kind: 'literal', value: 'sh' },
			{ kind: 'literal', value: '-c' },
			{ kind: 'literal', value: START_SCRIPT },
		],
	},
	volumes: [
		{
			name: 'data',
			mountPath: '/data',
			sizeGiB: { minimum: 1, default: 1, maximum: 20 },
			description: 'The SQLite database with checks, pings and accounts.',
			backup: true,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Healthchecks',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			policy: { protocol: 'http', visibility: 'public' },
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
	externalProbe: {
		kind: 'http',
		exposure: 'web',
		path: '/health',
		expectStatus: 200,
	},
	outputs: [
		{
			id: 'webUrl',
			label: 'Web address',
			kind: 'url',
			value: { kind: 'exposure', exposure: 'web', field: 'url' },
			copyable: true,
		},
		{
			id: 'adminEmail',
			label: 'Administrator email',
			kind: 'text',
			value: { kind: 'input', input: 'adminEmail' },
			copyable: true,
		},
		{
			id: 'adminPassword',
			label: 'Administrator password',
			kind: 'credential',
			value: { kind: 'input', input: 'adminPassword' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'same-major' },
});
