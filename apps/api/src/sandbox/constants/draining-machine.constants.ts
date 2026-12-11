/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const DRAINING_SANDBOX_LOCK_TTL_SECONDS = 30;

export const DRAINING_MIGRATION_LOCK_TTL_SECONDS = 60;

export const DRAINING_CURSOR = {
	MIGRATE: 'migrate',
	BACKUP_RETRY: 'backup-retry',
	RECOVER: 'recover',
} as const;

export type DrainingCursor =
	(typeof DRAINING_CURSOR)[keyof typeof DRAINING_CURSOR];

export function drainingCursorKey(
	cursor: DrainingCursor,
	machineId: string
): string {
	return `draining-cursor:${cursor}:${machineId}`;
}

export const DRAINING_FORCE_STOP_MARGIN_SECONDS = 60;
