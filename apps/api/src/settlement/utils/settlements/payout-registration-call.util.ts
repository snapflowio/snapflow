/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type PayoutAddress,
	snapflowEscrowAbi,
} from '@snapflow/contracts/escrow';
import { encodeFunctionData, type Hex } from 'viem';
import type { HostPayoutRegistration } from '../../entities/host-payout-registration.entity';
import { chainSeconds } from '../escrow/escrow-amount.util';

type RegisteredPayout = Pick<
	HostPayoutRegistration,
	'hostAddress' | 'payoutAddress' | 'nonce' | 'deadline'
>;

export function payoutAddressOf(registration: RegisteredPayout): PayoutAddress {
	return {
		host: registration.hostAddress,
		payout: registration.payoutAddress,
		nonce: BigInt(registration.nonce),
		deadline: chainSeconds(registration.deadline),
	};
}

export function payoutRegistrationCalldata(
	registration: RegisteredPayout,
	signature: Hex
): Hex {
	const { host, payout, deadline } = payoutAddressOf(registration);
	return encodeFunctionData({
		abi: snapflowEscrowAbi,
		functionName: 'setPayoutAddressWithSig',
		args: [host, payout, deadline, signature],
	});
}
