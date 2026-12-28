/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const MISSING_RUNTIME_ERROR_REASON = 'Its machine no longer has it';

export const MACHINE_FAULT_ERROR_REASON =
	'The machine could not run it because of a fault on the machine';

export const MACHINE_FULL_ERROR_REASON =
	'The machine has no room for it at the moment';

export const DISK_FULL_ERROR_REASON = 'Its disk is full, so it could not start';

export const SYNC_INTERNAL_ERROR_REASON =
	'The state change failed because of an internal error';

export const CONVERGENCE_TIMEOUT_REASON = {
	CREATING: 'The creation timed out',
	STARTING: 'The start timed out',
	RESUMING: 'The resume timed out',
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
