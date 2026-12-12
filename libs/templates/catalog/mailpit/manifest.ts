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

const WEB_PORT = 8025;
const SMTP_PORT = 1025;
const SMTP_CONNECTIONS_PER_SOURCE = 20;
const DEFAULT_KEPT_MESSAGES = 5000;
const MAXIMUM_KEPT_MESSAGES = 1_000_000;
const SMTP_USER = 'smtp';
const SMTP_AUTH_FILE = '/tmp/mailpit-smtp-auth';
const SELF_SIGNED_CERTIFICATE_PREFIX = 'sans:';
const MAILPIT_BINARY = '/mailpit';

const START_SCRIPT = `umask 077 && printf '${SMTP_USER}:%s\\n' "$MAILPIT_SMTP_PASSWORD" > ${SMTP_AUTH_FILE} && exec ${MAILPIT_BINARY}`;

const SELF_SIGNED_CERTIFICATE = {
	kind: 'concat',
	parts: [
		{ kind: 'literal', value: SELF_SIGNED_CERTIFICATE_PREFIX },
		{ kind: 'exposure', exposure: 'smtp', field: 'publicHost' },
	],
} as const;

export const mailpit = defineTemplate({
	id: 'mailpit',
	version: {
		app: '1.34.1',
		upstream: 'https://github.com/axllent/mailpit/releases/tag/v1.34.1',
	},
	image: {
		kind: 'upstream',
		reference:
			'axllent/mailpit:v1.34.1@sha256:1c0beb8db617aa61841cfcbb166529a6c246f606059038e3b0bf08d609fbfb3d',
	},
	presentation: {
		name: 'Mailpit',
		tagline: 'Catch-all SMTP server and inbox for testing email',
		description:
			'Mailpit accepts every email your apps send over SMTP and shows it in a web inbox instead of delivering it, with HTML and plain-text views, headers, attachments, link and spam checks, and an API for automated tests. Nothing is ever relayed to real recipients.',
		category: 'developer',
		tags: ['email', 'smtp', 'testing'],
		links: [
			{ label: 'Mailpit docs', url: 'https://mailpit.axllent.org/docs/' },
		],
		availability: 'published',
		instructions: [
			'Point your app at the SMTP address with the user and password shown on the deployment, using STARTTLS.',
			'The certificate is self-signed, so turn off certificate verification in the SMTP client.',
			'Open the web address to read the caught messages.',
		],
	},
	licences: [
		{
			id: 'mailpit',
			subject: 'application',
			name: 'MIT License',
			spdx: 'MIT',
			url: 'https://github.com/axllent/mailpit/blob/develop/LICENSE',
			acceptance: { required: false },
		},
	],
	resources: {
		cpu: { minimum: 1, recommended: 1 },
		memoryGiB: { minimum: 1, recommended: 1 },
		diskGiB: { minimum: 1, recommended: 1 },
		gpu: 'none',
	},
	inputs: [
		{
			kind: 'number',
			name: 'maxMessages',
			label: 'Messages to keep',
			description: 'The oldest messages are deleted beyond this; 0 keeps all.',
			mutability: 'mutable',
			minimum: 0,
			maximum: MAXIMUM_KEPT_MESSAGES,
			default: DEFAULT_KEPT_MESSAGES,
		},
		{
			kind: 'generated',
			name: 'smtpPassword',
			label: 'SMTP password',
			mutability: 'immutable',
			alphabet: 'alphanumeric',
			length: 32,
			reveal: true,
		},
		{
			kind: 'boolean',
			name: 'publicSmtp',
			label: 'Public SMTP',
			description:
				'Publish the SMTP server on a public address. Senders still need the password.',
			mutability: 'mutable',
			default: true,
		},
	],
	runtime: {
		env: {
			MP_DATABASE: { kind: 'literal', value: '/data/mailpit.db' },
			MP_MAX_MESSAGES: { kind: 'input', input: 'maxMessages' },
			MP_SMTP_AUTH_FILE: { kind: 'literal', value: SMTP_AUTH_FILE },
			MP_SMTP_TLS_CERT: SELF_SIGNED_CERTIFICATE,
			MP_SMTP_TLS_KEY: SELF_SIGNED_CERTIFICATE,
			MAILPIT_SMTP_PASSWORD: { kind: 'input', input: 'smtpPassword' },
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
			sizeGiB: { minimum: 1, default: 2, maximum: 20 },
			description:
				'The caught messages. They are test mail, so they are not backed up.',
			backup: false,
		},
	],
	exposures: [
		{
			name: 'web',
			label: 'Inbox',
			port: WEB_PORT,
			publish: 'always',
			primary: true,
			policy: { protocol: 'http', visibility: 'protected', streaming: true },
		},
		{
			name: 'smtp',
			label: 'SMTP',
			port: SMTP_PORT,
			publish: { input: 'publicSmtp' },
			reservePort: true,
			policy: {
				protocol: 'tcp',
				connectionsPerSource: SMTP_CONNECTIONS_PER_SOURCE,
			},
		},
	],
	workload: {
		stopSignal: 'SIGTERM',
		stopGracePeriodSeconds: 30,
		restartPolicy: { kind: 'on-failure' },
		readiness: {
			probe: { kind: 'exec', command: [MAILPIT_BINARY, 'readyz'] },
			startGraceSeconds: 120,
			intervalSeconds: 5,
		},
		autoStop: 'never',
	},
	externalProbe: { kind: 'route-active' },
	outputs: [
		{
			id: 'webUrl',
			label: 'Inbox',
			kind: 'url',
			value: { kind: 'exposure', exposure: 'web', field: 'url' },
			copyable: true,
		},
		{
			id: 'smtpHost',
			label: 'SMTP host',
			kind: 'address',
			value: { kind: 'exposure', exposure: 'smtp', field: 'publicHost' },
			copyable: true,
		},
		{
			id: 'smtpPort',
			label: 'SMTP port',
			kind: 'text',
			value: { kind: 'exposure', exposure: 'smtp', field: 'publicPort' },
			copyable: true,
		},
		{
			id: 'smtpUser',
			label: 'SMTP user',
			kind: 'text',
			value: { kind: 'literal', value: SMTP_USER },
			copyable: true,
		},
		{
			id: 'smtpPassword',
			label: 'SMTP password',
			kind: 'credential',
			value: { kind: 'input', input: 'smtpPassword' },
			copyable: true,
		},
	],
	network: { hostAddressAdvertising: 'none' },
	upgrade: { dataCompatibility: 'any' },
});
