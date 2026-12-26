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
} from '@snapflow/contracts/payouts';
import { type Address, isAddressEqual, zeroAddress } from 'viem';
import type { SupplierAccount } from '../../entities/payouts/supplier-account.entity';
import { MachinePayoutState } from '../../enums/payouts/machine-payout-state.enum';
import { chainSeconds } from '../escrow/escrow-amount.util';

const NO_CHANGE_AT = 0n;

export type ProjectedPayout = Pick<
	SupplierAccount,
	'payoutAddress' | 'pendingPayoutAddress' | 'pendingEffectiveAt'
>;

export function projectedPayoutPin(account: ProjectedPayout | null): PayoutPin {
	return {
		current: account?.payoutAddress ?? zeroAddress,
		pending: account?.pendingPayoutAddress ?? zeroAddress,
		effectiveAt: account?.pendingEffectiveAt
			? chainSeconds(account.pendingEffectiveAt)
			: NO_CHANGE_AT,
	};
}

interface PayoutStateInput {
	account: ProjectedPayout | null;
	payoutWallet: Address | null;
	registering: boolean;
	now: Date;
}

export function payoutPinnedTo(
	pin: PayoutPin,
	payoutWallet: Address | null,
	now: Date
): boolean {
	const at = chainSeconds(now);
	if (payoutWallet === null || pendingPayoutChange(pin, at)) return false;
	const effective = effectivePayout(pin, at);
	return effective !== null && isAddressEqual(effective, payoutWallet);
}

export function machinePayoutState(
	input: PayoutStateInput
): MachinePayoutState {
	const pin = projectedPayoutPin(input.account);
	const pending = pendingPayoutChange(pin, chainSeconds(input.now));
	if (pending) {
		return input.payoutWallet !== null &&
			isAddressEqual(pending.payout, input.payoutWallet)
			? MachinePayoutState.CHANGE_PENDING
			: MachinePayoutState.UNAPPROVED_CHANGE;
	}
	if (payoutPinnedTo(pin, input.payoutWallet, input.now)) {
		return MachinePayoutState.PINNED;
	}
	return input.registering
		? MachinePayoutState.REGISTERING
		: MachinePayoutState.UNREGISTERED;
}
