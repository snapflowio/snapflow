/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum BackupErrorCode {
	LIMIT_REACHED = 'backup_limit_reached',
	OPERATION_RUNNING = 'backup_operation_running',
	RUN_ENDED = 'backup_run_ended',
	FILE_NOT_FOUND = 'backup_file_not_found',
	FILE_KIND = 'backup_file_kind',
	FILE_ENGINE = 'backup_file_engine',
	FILE_VERSION = 'backup_file_version',
}
