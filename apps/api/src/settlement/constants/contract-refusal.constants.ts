/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ContractErrorName } from 'viem';
import type { SETTLEMENT_CONTRACTS_ABI } from './escrow.constants';

export const CONTRACT_REFUSAL_REASON: Partial<
	Record<ContractErrorName<typeof SETTLEMENT_CONTRACTS_ABI>, string>
> = {
	EnforcedPause:
		'Snapflow paused deposits in an emergency. Withdrawals still work. Try again later.',
	ZeroAmount: 'the amount must be above zero',
	InsufficientFreeBalance: 'the escrow balance does not cover this amount',
	NoWithdrawalPending: 'no withdrawal is pending',
	WithdrawalLocked: 'the withdrawal is still waiting out its delay',
	TotalDepositCapExceeded: 'the escrow has reached its total deposit limit',
	AccountDepositCapExceeded:
		'the deposit would pass the balance limit of one team wallet',
	DepositsRefused: 'deposits are closed for this team wallet',
	DepositRefused: 'deposits are closed for this team wallet',
	Suspended: 'payments from this team wallet are suspended',
	InvalidSignerScope:
		'the spend limits or the end date of automatic payments are not valid',
	SignerAlreadyBound: 'the payment key already belongs to another team wallet',
	SignerAlreadyThawing: 'automatic payments are already being turned off',
	SignerNotThawing: 'automatic payments are not being turned off',
	SignerStillThawing: 'automatic payments are still being turned off',
	AutoTopUpIntervalTooShort: 'the time between automatic top-ups is too short',
	NothingToWithdraw: 'nothing is ready to withdraw',
};
