/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	GITHUB_API_URL,
	GITHUB_DATA_RESIDENCY_SUFFIX,
	GITHUB_ENTERPRISE_API_PATH,
	GITHUB_WEB_HOST,
} from '../constants/github.constants';

export function githubApiUrl(webUrl: string): string {
	const { origin, protocol, host } = new URL(webUrl);
	if (host === GITHUB_WEB_HOST) return GITHUB_API_URL;
	return host.endsWith(GITHUB_DATA_RESIDENCY_SUFFIX)
		? `${protocol}//api.${host}`
		: `${origin}${GITHUB_ENTERPRISE_API_PATH}`;
}

export function githubAppCreationUrl(
	webUrl: string,
	organization: string | undefined,
	state: string
): string {
	const owner = organization ? `/organizations/${organization}` : '';
	const url = new URL(`${webUrl}${owner}/settings/apps/new`);
	url.searchParams.set('state', state);
	return url.href;
}

export function githubInstallUrl(appUrl: string, state: string): string {
	const url = new URL(`${appUrl}/installations/new`);
	url.searchParams.set('state', state);
	return url.href;
}
