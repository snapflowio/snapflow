/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EscrowAccount } from '../../entities/escrow/escrow-account.entity';

type SuspensionFacts = Pick<
	EscrowAccount,
	'suspensionEndsAt' | 'depositDeniedAt'
>;

export function accountSuspended(
	account: SuspensionFacts | null,
	now: Date
): boolean {
	return account?.suspensionEndsAt != null && account.suspensionEndsAt > now;
}

export function depositsRefused(
	account: SuspensionFacts | null,
	now: Date
): boolean {
	return accountSuspended(account, now) || account?.depositDeniedAt != null;
}
