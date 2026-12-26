/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum ComposeErrorCode {
	NOT_FOUND = 'compose_not_found',
	SOURCE_NOT_DEPLOYABLE = 'compose_source_not_deployable',
	FILE_CHANGED = 'compose_file_changed',
	FILE_INVALID = 'compose_file_invalid',
	FILE_UNREADABLE = 'compose_file_unreadable',
	SECRET_OUTSIDE_ENV = 'compose_secret_outside_env',
	PREPARATION_FAILED = 'compose_preparation_failed',
	PREPARATION_TIMED_OUT = 'compose_preparation_timed_out',
	NO_CAPACITY = 'compose_no_capacity',
	VARIABLE_REQUIRED = 'compose_variable_required',
}
