/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export interface ClientCredentials {
	clientId: string;
	clientSecret: string;
}

export function clientCredentials(
	prefix: string,
	clientId: string | undefined,
	clientSecret: string | undefined
): ClientCredentials | undefined {
	if (clientId === undefined && clientSecret === undefined) return undefined;
	if (clientId === undefined || clientSecret === undefined) {
		throw new Error(
			`${prefix}_CLIENT_ID and ${prefix}_CLIENT_SECRET must be set together`
		);
	}
	return { clientId, clientSecret };
}
