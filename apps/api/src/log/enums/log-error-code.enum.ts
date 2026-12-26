/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum LogErrorCode {
	SOURCE_NOT_ASSIGNED = 'log_source_not_assigned',
	CHUNK_NOT_UPLOADED = 'log_chunk_not_uploaded',
	CHUNK_SIZE_CHANGED = 'log_chunk_size_changed',
	BUDGET_EXCEEDED = 'log_budget_exceeded',
	BUILD_LOGS_NOT_FOUND = 'build_logs_not_found',
}
