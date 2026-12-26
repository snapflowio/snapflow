/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const TaxFormNoticeReason = {
	REQUESTED: 'requested',
	HELD: 'held',
	EXPIRED: 'expired',
	INVALID: 'invalid',
} as const;

export type TaxFormNoticeReason =
	(typeof TaxFormNoticeReason)[keyof typeof TaxFormNoticeReason];
