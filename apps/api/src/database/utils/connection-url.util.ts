/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { DatabaseEndpoint } from '../types/database-engine.types';

export interface ConnectionUrlParts {
	scheme: string;
	user: string;
	password: string;
	endpoint: DatabaseEndpoint;
	path?: string;
	query?: Readonly<Record<string, string>>;
}

export function connectionUrl({
	scheme,
	user,
	password,
	endpoint: { host, port },
	path = '',
	query = {},
}: ConnectionUrlParts): string {
	const credentials = `${encodeURIComponent(user)}:${encodeURIComponent(password)}`;
	const parameters = new URLSearchParams(query).toString();
	const search = parameters ? `?${parameters}` : '';
	const suffix = path || search ? `/${encodeURIComponent(path)}${search}` : '';
	return `${scheme}://${credentials}@${host}:${port}${suffix}`;
}
