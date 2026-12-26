/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum DatabaseErrorCode {
	NOT_FOUND = 'database_not_found',
	NOT_RUNNING = 'database_not_running',
	DEPLOYMENT_IN_PROGRESS = 'database_deployment_in_progress',
	ROOT_USER_UNSUPPORTED = 'database_root_user_unsupported',
	PASSWORD_CHANGE_PENDING = 'database_password_change_pending',
	PASSWORD_CHANGE_FAILED = 'database_password_change_failed',
	PASSWORD_REJECTED = 'database_password_rejected',
	PASSWORD_CHARACTERS_UNSUPPORTED = 'database_password_characters_unsupported',
	REBUILD_NOT_CONFIRMED = 'database_rebuild_not_confirmed',
	DATA_VOLUME_MISMATCH = 'database_data_volume_mismatch',
	TLS_UNSUPPORTED = 'database_tls_unsupported',
}
