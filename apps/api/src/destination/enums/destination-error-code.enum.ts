/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum DestinationErrorCode {
	NOT_FOUND = 'destination_not_found',
	LIMIT_REACHED = 'destination_limit_reached',
	CONNECTION_FAILED = 'destination_connection_failed',
	IN_USE = 'destination_in_use',
	CHANGED = 'destination_changed',
	FILE_DELETION_PENDING = 'destination_file_deletion_pending',
	ENCRYPTION_KEY_INVALID = 'destination_encryption_key_invalid',
	ENCRYPTION_KEY_FIXED = 'destination_encryption_key_fixed',
	ENCRYPTION_KEY_MISSING = 'destination_encryption_key_missing',
	FILE_NOT_FOUND = 'destination_file_not_found',
	FILE_UNREADABLE = 'destination_file_unreadable',
}
