/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const MISSING_RUNTIME_ERROR_REASON =
	'Sandbox runtime is missing on its machine';

export const SYNC_INTERNAL_ERROR_REASON =
	'Sandbox state change failed because of an internal error';

export const CONVERGENCE_TIMEOUT_REASON = {
	CREATING: 'Timeout while creating sandbox',
	STARTING: 'Timeout while starting sandbox',
	RESUMING: 'Timeout while resuming sandbox',
} as const;

const API_RECOVERABLE_ERROR_REASONS: ReadonlySet<string> = new Set([
	CONVERGENCE_TIMEOUT_REASON.CREATING,
	CONVERGENCE_TIMEOUT_REASON.STARTING,
	MISSING_RUNTIME_ERROR_REASON,
]);

export function isApiRecoverableError(
	errorReason: string | null | undefined
): boolean {
	return errorReason ? API_RECOVERABLE_ERROR_REASONS.has(errorReason) : false;
}
