/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum VerificationErrorCode {
	REVIEW_NOT_FOUND = 'verification_review_not_found',
	REVIEW_NOT_OPEN = 'verification_review_not_open',
	BAN_SOURCE_NOT_FOUND = 'hardware_ban_source_not_found',
	BAN_SOURCE_WITHOUT_MACHINE = 'hardware_ban_source_without_machine',
	HARDWARE_UNREPORTED = 'hardware_ban_hardware_unreported',
	BANNED_HARDWARE_NOT_FOUND = 'banned_hardware_not_found',
}
