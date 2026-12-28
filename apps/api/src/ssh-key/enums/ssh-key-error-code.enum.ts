/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum SshKeyErrorCode {
	NOT_FOUND = 'ssh_key_not_found',
	LIMIT_REACHED = 'ssh_key_limit_reached',
	INVALID = 'ssh_key_invalid',
	DUPLICATE = 'ssh_key_duplicate',
	IN_USE = 'ssh_key_in_use',
	KNOWN_HOST_NOT_FOUND = 'ssh_known_host_not_found',
	HOST_KEY_CHANGED = 'ssh_host_key_changed',
}
