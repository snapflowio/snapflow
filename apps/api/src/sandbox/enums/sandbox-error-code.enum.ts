/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum SandboxErrorCode {
	NOT_FOUND = 'sandbox_not_found',
	NAME_TAKEN = 'sandbox_name_taken',
	SOURCE_INVALID = 'sandbox_source_invalid',
	INTERVAL_INVALID = 'sandbox_interval_invalid',
	LABELS_INVALID = 'sandbox_labels_invalid',
	LABELS_RESERVED = 'sandbox_labels_reserved',
	ENVIRONMENT_REQUIRED = 'sandbox_environment_required',
	FORK_NOT_SUPPORTED = 'sandbox_fork_not_supported',
}
