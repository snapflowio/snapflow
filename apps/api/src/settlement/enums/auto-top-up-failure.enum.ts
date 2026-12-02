/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const AutoTopUpFailure = {
	ALLOWANCE_TOO_LOW: 'allowance_too_low',
	BALANCE_TOO_LOW: 'balance_too_low',
	RELAY_FEE_ABOVE_CAP: 'relay_fee_above_cap',
	REVERTED: 'reverted',
	TRANSACTION_FAILED: 'transaction_failed',
} as const;

export type AutoTopUpFailure =
	(typeof AutoTopUpFailure)[keyof typeof AutoTopUpFailure];
