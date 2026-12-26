/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum GitSourceErrorCode {
	PROVIDER_MISMATCH = 'git_source_provider_mismatch',
	NOT_BROWSABLE = 'git_source_not_browsable',
	DIRECTORY_NOT_FOUND = 'git_source_directory_not_found',
	FILE_NOT_FOUND = 'git_source_file_not_found',
	FETCH_FAILED = 'git_source_fetch_failed',
	FETCH_TIMED_OUT = 'git_source_fetch_timed_out',
	BROWSE_FAILED = 'repository_browse_failed',
	BROWSE_TIMED_OUT = 'repository_browse_timed_out',
	TOO_LARGE = 'git_source_too_large',
	LARGE_FILE_UNAVAILABLE = 'git_source_large_file_unavailable',
}
