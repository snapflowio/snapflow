/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { join } from 'node:path';
import type { GitSshRemote } from '@snapflow/schemas/git-provider/utils/git-remote.util';
import type { OutboundPolicy } from '../../infra/outbound/types/outbound.types';
import {
	GIT_PROCESS,
	GIT_TRANSPORT,
	GIT_WORKSPACE,
} from '../constants/git-fetch.constants';

export function gitEnvironment(
	directory: string,
	{ allowHttp }: Pick<OutboundPolicy, 'allowHttp'>
): NodeJS.ProcessEnv {
	return {
		PATH: GIT_PROCESS.PATH,
		LANG: GIT_PROCESS.LOCALE,
		HOME: directory,
		GIT_ALLOW_PROTOCOL: allowHttp
			? GIT_TRANSPORT.EVERY_PROTOCOL
			: GIT_TRANSPORT.SECURE_PROTOCOLS,
		GIT_CONFIG_GLOBAL: join(directory, GIT_WORKSPACE.GIT_CONFIG),
		GIT_CONFIG_NOSYSTEM: '1',
		GIT_SSH_COMMAND: `${GIT_PROCESS.SSH} -F '${join(directory, GIT_WORKSPACE.SSH_CONFIG)}'`,
		GIT_SSH_VARIANT: GIT_PROCESS.SSH,
		GIT_TERMINAL_PROMPT: '0',
	};
}

export function gitConfiguration(proxy: string): string {
	return lines([
		'[core]',
		'hooksPath = /dev/null',
		`bigFileThreshold = ${GIT_PROCESS.STREAMED_FILE_BYTES}`,
		'[init]',
		'defaultBranch = main',
		'templateDir =',
		'[advice]',
		'detachedHead = false',
		'[credential]',
		'helper =',
		'[fetch]',
		'unpackLimit = 1',
		'[gc]',
		'auto = 0',
		'[maintenance]',
		'auto = false',
		'[pack]',
		'threads = 1',
		'[http]',
		`proxy = ${proxy}`,
		`lowSpeedLimit = ${GIT_TRANSPORT.STALLED_BYTES_PER_SECOND}`,
		`lowSpeedTime = ${GIT_TRANSPORT.STALLED_SECONDS}`,
	]);
}

export function sshConfiguration(
	directory: string,
	{ host }: GitSshRemote,
	address: string
): string {
	return lines([
		`Match originalhost ${host}`,
		`HostName ${address}`,
		`HostKeyAlias ${host}`,
		'Match all',
		`HostName ${GIT_TRANSPORT.REFUSED_SSH_HOST}`,
		'BatchMode yes',
		'PreferredAuthentications publickey',
		`IdentityAgent "${join(directory, GIT_WORKSPACE.AGENT_SOCKET)}"`,
		'IdentityFile none',
		`UserKnownHostsFile "${join(directory, GIT_WORKSPACE.KNOWN_HOSTS)}"`,
		'GlobalKnownHostsFile /dev/null',
		'StrictHostKeyChecking yes',
		'UpdateHostKeys no',
		'ClearAllForwardings yes',
		'ForwardAgent no',
		'RequestTTY no',
		'LogLevel ERROR',
		`ConnectTimeout ${GIT_TRANSPORT.CONNECT_TIMEOUT_SECONDS}`,
		`ServerAliveInterval ${GIT_TRANSPORT.ALIVE_INTERVAL_SECONDS}`,
		`ServerAliveCountMax ${GIT_TRANSPORT.MAXIMUM_MISSED_REPLIES}`,
	]);
}

function lines(entries: readonly string[]): string {
	return `${entries.join('\n')}\n`;
}
