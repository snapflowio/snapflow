/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { posix } from 'node:path';
import {
	GitRemoteProtocol,
	parseGitRemote,
} from '@snapflow/schemas/git-provider/utils/git-remote.util';
import { COMPOSE_GIT_CONTEXT } from '../constants/compose.constants';

const HTTPS_PROTOCOL = 'https:';
const LEADING_SEPARATORS = /^\/+/;
const PARENT_DIRECTORY = '..';

export interface GitBuildContext {
	url: string;
	reference: string;
	directory: string;
}

export function gitBuildContext(context: string): GitBuildContext | null {
	const [address = '', fragment = ''] = splitOnce(
		context,
		COMPOSE_GIT_CONTEXT.FRAGMENT_SEPARATOR
	);
	const url = repositoryUrl(address);
	if (!url) return null;
	const [reference, subdirectory] = splitOnce(
		fragment,
		COMPOSE_GIT_CONTEXT.DIRECTORY_SEPARATOR
	);
	const directory = posix.normalize(
		subdirectory?.replace(LEADING_SEPARATORS, '') ||
			COMPOSE_GIT_CONTEXT.ROOT_DIRECTORY
	);
	if (
		directory === PARENT_DIRECTORY ||
		directory.startsWith(`${PARENT_DIRECTORY}${posix.sep}`)
	) {
		return null;
	}
	return {
		url,
		reference: reference || COMPOSE_GIT_CONTEXT.DEFAULT_REFERENCE,
		directory,
	};
}

function repositoryUrl(address: string): string | null {
	if (address.startsWith(COMPOSE_GIT_CONTEXT.GITHUB_SHORTHAND)) {
		return httpRepository(`${COMPOSE_GIT_CONTEXT.HTTPS_PREFIX}${address}`);
	}
	const url = URL.parse(address);
	if (url?.protocol === HTTPS_PROTOCOL) {
		return url.pathname.endsWith(COMPOSE_GIT_CONTEXT.REPOSITORY_SUFFIX)
			? httpRepository(address)
			: null;
	}
	if (
		!address.startsWith(COMPOSE_GIT_CONTEXT.SCP_PREFIX) &&
		!address.startsWith(COMPOSE_GIT_CONTEXT.SSH_PREFIX)
	) {
		return null;
	}
	const remote = parseGitRemote(address);
	return remote?.protocol === GitRemoteProtocol.SSH
		? httpRepository(
				`${COMPOSE_GIT_CONTEXT.HTTPS_PREFIX}${remote.host}/${remote.path.replace(LEADING_SEPARATORS, '')}`
			)
		: null;
}

function httpRepository(address: string): string | null {
	const remote = parseGitRemote(address);
	return remote?.protocol === GitRemoteProtocol.HTTP ? remote.url : null;
}

function splitOnce(value: string, separator: string): [string, string?] {
	const index = value.indexOf(separator);
	return index === -1
		? [value]
		: [value.slice(0, index), value.slice(index + separator.length)];
}
