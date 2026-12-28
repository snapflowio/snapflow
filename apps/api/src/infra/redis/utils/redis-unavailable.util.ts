/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const REDIS_UNAVAILABLE_MESSAGES: ReadonlySet<string> = new Set([
	"Stream isn't writeable and enableOfflineQueue options is false",
	'Connection is closed.',
	'Command timed out',
]);

const REDIS_SOCKET_TIMEOUT_MESSAGE_PREFIX = 'Socket timeout.';
const REDIS_RETRIES_EXHAUSTED_ERROR_NAME = 'MaxRetriesPerRequestError';

export function isRedisUnavailableError(error: unknown): boolean {
	return (
		error instanceof Error &&
		(error.name === REDIS_RETRIES_EXHAUSTED_ERROR_NAME ||
			REDIS_UNAVAILABLE_MESSAGES.has(error.message) ||
			error.message.startsWith(REDIS_SOCKET_TIMEOUT_MESSAGE_PREFIX))
	);
}
