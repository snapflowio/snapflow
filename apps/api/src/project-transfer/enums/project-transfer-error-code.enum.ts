/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum ProjectTransferErrorCode {
	FILE_INVALID = 'project_file_invalid',
	FILE_TOO_NEW = 'project_file_too_new',
	FILE_LOCKED = 'project_file_locked',
	TOO_LARGE = 'project_export_too_large',
}
