/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	effectivePayout,
	type PayoutPin,
	pendingPayoutChange,
} from '@snapflow/contracts';
import { type Address, isAddressEqual, zeroAddress } from 'viem';
import type { EscrowAccount } from '../../entities/escrow-account.entity';
import { MachinePayoutState } from '../../enums/machine-payout-state.enum';
import { chainSeconds } from '../escrow/escrow-amount.util';

const NO_CHANGE_AT = 0n;

export type ProjectedPayout = Pick<
	EscrowAccount,
	'payoutAddress' | 'pendingPayoutAddress' | 'payoutEffectiveAt'
>;

export function projectedPayoutPin(account: ProjectedPayout | null): PayoutPin {
	return {
		current: account?.payoutAddress ?? zeroAddress,
		pending: account?.pendingPayoutAddress ?? zeroAddress,
		effectiveAt: account?.payoutEffectiveAt
			? chainSeconds(account.payoutEffectiveAt)
			: NO_CHANGE_AT,
	};
}

export function projectedEffectivePayout(
	account: ProjectedPayout | null,
	now: Date
): Address | null {
	return effectivePayout(projectedPayoutPin(account), chainSeconds(now));
}

interface PayoutStateInput {
	account: ProjectedPayout | null;
	payoutWallet: Address | null;
	registering: boolean;
	now: Date;
}

export function machinePayoutState(
	input: PayoutStateInput
): MachinePayoutState {
	const pin = projectedPayoutPin(input.account);
	const now = chainSeconds(input.now);
	const pending = pendingPayoutChange(pin, now);
	if (pending) {
		return input.payoutWallet !== null &&
			isAddressEqual(pending.payout, input.payoutWallet)
			? MachinePayoutState.CHANGE_PENDING
			: MachinePayoutState.UNAPPROVED_CHANGE;
	}
	const effective = effectivePayout(pin, now);
	if (
		effective !== null &&
		input.payoutWallet !== null &&
		isAddressEqual(effective, input.payoutWallet)
	) {
		return MachinePayoutState.PINNED;
	}
	return input.registering
		? MachinePayoutState.REGISTERING
		: MachinePayoutState.UNREGISTERED;
}
