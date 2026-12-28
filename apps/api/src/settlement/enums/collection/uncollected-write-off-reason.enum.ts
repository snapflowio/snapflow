/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const UncollectedWriteOffReason = {
	CLAIM_DEADLINE: 'claim_deadline',
	SANCTIONS: 'sanctions',
	ORGANIZATION_DELETED: 'organization_deleted',
	UNSIGNED_AGED: 'unsigned_aged',
} as const;

export type UncollectedWriteOffReason =
	(typeof UncollectedWriteOffReason)[keyof typeof UncollectedWriteOffReason];
