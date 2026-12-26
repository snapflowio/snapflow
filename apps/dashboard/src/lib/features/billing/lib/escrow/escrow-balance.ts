/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EscrowAccount } from '@snapflow/api-client';
import { formatUsd, hasMicroUsd } from '#lib/utils/usd.ts';

type HeldAccount = Pick<EscrowAccount, 'freeMicroUsd' | 'pendingMicroUsd'>;

type BreakdownAccount = HeldAccount &
	Pick<EscrowAccount, 'creditMicroUsd' | 'outstandingMicroUsd'>;

export function escrowDepositedMicroUsd(account: HeldAccount): string {
	return (
		BigInt(account.freeMicroUsd) + BigInt(account.pendingMicroUsd)
	).toString();
}

export function holdsFunds(
	account: HeldAccount & Pick<EscrowAccount, 'autoSweep' | 'creditMicroUsd'>
): boolean {
	return [
		escrowDepositedMicroUsd(account),
		account.creditMicroUsd,
		account.autoSweep.movingMicroUsd,
	].some(hasMicroUsd);
}

export function availableBreakdown(account: BreakdownAccount): string {
	const deposited = `Deposited ${formatUsd(escrowDepositedMicroUsd(account))}`;
	return [
		hasMicroUsd(account.creditMicroUsd)
			? `${deposited} + credit ${formatUsd(account.creditMicroUsd)}`
			: deposited,
		`pending charges ${formatUsd(account.outstandingMicroUsd)}`,
		`withdrawing ${formatUsd(account.pendingMicroUsd)}`,
	].join(' − ');
}
