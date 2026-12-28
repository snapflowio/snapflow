/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const HostProfileErrorCode = {
	HOST_NOT_FOUND: 'host_not_found',
	VERIFICATION_ALREADY_REQUESTED: 'host_verification_already_requested',
	VERIFICATION_ALREADY_GRANTED: 'host_verification_already_granted',
	VERIFICATION_KIND_REQUIRED: 'host_verification_kind_required',
	VERIFICATION_NAME_CHANGED: 'host_verification_name_changed',
} as const;

export const HOST_VERIFICATION_VALIDITY_DAYS = 365;
