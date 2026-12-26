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

export enum GitRemoteProtocol {
	HTTP = 'http',
	SSH = 'ssh',
}

export interface GitHttpRemote {
	protocol: GitRemoteProtocol.HTTP;
	url: string;
}

export interface GitSshRemote {
	protocol: GitRemoteProtocol.SSH;
	username: string;
	host: string;
	port: number;
	path: string;
}

export type GitRemote = GitHttpRemote | GitSshRemote;

const DEFAULT_SSH_PORT = 22;
const DEFAULT_SSH_USERNAME = 'git';
const HTTP_PROTOCOLS: ReadonlySet<string> = new Set(['https:', 'http:']);
const SSH_PROTOCOL = 'ssh:';
const USERNAME_PATTERN = /^[a-z\d_][\w.-]*$/i;
const HOST_PATTERN = /^[a-z\d][a-z\d.-]*$/i;
const PATH_PATTERN = /^[\w/~](?:[\w./~+-]|%[\da-f]{2})*$/i;
const CONTROL_CHARACTERS = /\p{Cc}/u;
const SCP_REMOTE_PATTERN =
	/^(?:(?<username>[^@/:]+)@)?(?<host>[^@/:]+):(?<path>(?!\/\/).+)$/;

function sshRemote(
	username: string,
	host: string,
	port: number,
	path: string
): GitSshRemote | null {
	return USERNAME_PATTERN.test(username) &&
		HOST_PATTERN.test(host) &&
		PATH_PATTERN.test(path)
		? {
				protocol: GitRemoteProtocol.SSH,
				username,
				host: host.toLowerCase(),
				port,
				path,
			}
		: null;
}

function httpRemote(url: URL): GitHttpRemote | null {
	const refused =
		url.username ||
		url.password ||
		url.search ||
		url.hash ||
		url.pathname === '/';
	return refused ? null : { protocol: GitRemoteProtocol.HTTP, url: url.href };
}

function decodedPath(path: string): string | null {
	try {
		const decoded = decodeURIComponent(path);
		return CONTROL_CHARACTERS.test(decoded) ? null : decoded;
	} catch {
		return null;
	}
}

function sshUrlRemote(url: URL): GitSshRemote | null {
	if (url.password || url.search || url.hash) return null;
	const remote = sshRemote(
		url.username || DEFAULT_SSH_USERNAME,
		url.hostname,
		Number(url.port) || DEFAULT_SSH_PORT,
		url.pathname
	);
	const path = remote && decodedPath(remote.path);
	return path ? { ...remote, path } : null;
}

export function parseGitRemote(value: string): GitRemote | null {
	const url = value.includes('://') ? URL.parse(value) : null;
	if (url && HTTP_PROTOCOLS.has(url.protocol)) return httpRemote(url);
	if (url?.protocol === SSH_PROTOCOL) return sshUrlRemote(url);
	const { username, host, path } = SCP_REMOTE_PATTERN.exec(value)?.groups ?? {};
	return host && path
		? sshRemote(username ?? DEFAULT_SSH_USERNAME, host, DEFAULT_SSH_PORT, path)
		: null;
}
