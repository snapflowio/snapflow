/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { API_BASE_PATH } from '#lib/config/service-paths.ts';

const API_KEY_VARIABLE = 'SNAPFLOW_API_KEY';
const SDK_PACKAGE = '@snapflow/sdk';
const SSH_ACCESS_MINUTES = 60;

export interface SandboxConnectSnippet {
	id: string;
	label: string;
	code: string;
}

export function sandboxConnectSnippets(
	sandboxId: string,
	origin: string
): SandboxConnectSnippet[] {
	const apiUrl = new URL(API_BASE_PATH, origin).href;
	const connect = [
		`import { Snapflow } from '${SDK_PACKAGE}';`,
		'',
		`const snapflow = new Snapflow({ apiUrl: '${apiUrl}' });`,
		`const sandbox = snapflow.sandbox('${sandboxId}');`,
	];
	return [
		{
			id: 'api',
			label: 'REST API',
			code: `curl -H "Authorization: Bearer $${API_KEY_VARIABLE}" \\\n  ${apiUrl}/sandbox/${sandboxId}`,
		},
		{
			id: 'sdk',
			label: 'TypeScript SDK',
			code: [
				...connect,
				"const result = await sandbox.process.exec('uname -a');",
				'console.log(result.stdout);',
			].join('\n'),
		},
		{
			id: 'ssh',
			label: 'SSH',
			code: [
				...connect,
				`const access = await sandbox.sshGrants.create({ expiresInMinutes: ${SSH_ACCESS_MINUTES} });`,
				'console.log(access.sshCommand);',
			].join('\n'),
		},
	];
}

export function firstSandboxSnippet(origin: string): string {
	const apiUrl = new URL(API_BASE_PATH, origin).href;
	return [
		`import { Snapflow, WorkloadMode } from '${SDK_PACKAGE}';`,
		'',
		'const snapflow = new Snapflow({',
		`  apiKey: process.env.${API_KEY_VARIABLE},`,
		`  apiUrl: '${apiUrl}',`,
		'});',
		'',
		'await using sandbox = await snapflow.sandboxes.create({',
		'  mode: WorkloadMode.Ephemeral,',
		"  image: 'ubuntu:24.04',",
		'});',
		"const result = await sandbox.process.exec('echo Hello from Snapflow');",
		'console.log(result.stdout);',
	].join('\n');
}
