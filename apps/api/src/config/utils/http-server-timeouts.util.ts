/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export function httpServerTimeouts(
	keepAliveTimeoutMilliseconds: number,
	headersTimeoutMilliseconds: number
) {
	if (headersTimeoutMilliseconds <= keepAliveTimeoutMilliseconds) {
		throw new Error(
			'HTTP_HEADERS_TIMEOUT_MS must be greater than HTTP_KEEP_ALIVE_TIMEOUT_MS'
		);
	}
	return {
		keepAliveTimeoutMilliseconds,
		headersTimeoutMilliseconds,
	};
}
