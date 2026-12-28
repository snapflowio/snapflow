/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import {
	decodeMultiSendTransactions,
	multiSendCallOnlyAbi,
	type SafeCall,
	SafeOperation,
} from '@snapflow/contracts/safe';
import { type Address, erc20Abi, type Hex, isAddressEqual } from 'viem';
import { decodedCall, type WalletCallContext } from './wallet-call-policy.util';

type OutflowContext = Pick<WalletCallContext, 'usdc' | 'escrow'>;

type PlainCall = Pick<SafeCall, 'to' | 'data'>;

function plainOutflow(to: Address, data: Hex, context: OutflowContext): bigint {
	if (isAddressEqual(to, context.usdc)) {
		const call = decodedCall(erc20Abi, data);
		return call?.functionName === 'transfer' ? call.args[1] : 0n;
	}
	if (isAddressEqual(to, context.escrow)) {
		const call = decodedCall(snapflowEscrowAbi, data);
		return call?.functionName === 'depositFor' ? call.args[1] : 0n;
	}
	return 0n;
}

function plainCalls(call: SafeCall): readonly PlainCall[] {
	if (call.operation !== SafeOperation.DELEGATE_CALL) return [call];
	const batch = decodedCall(multiSendCallOnlyAbi, call.data);
	return batch ? decodeMultiSendTransactions(batch.args[0]) : [];
}

export function walletUsdcOutflow(
	call: SafeCall,
	context: OutflowContext
): bigint {
	return plainCalls(call).reduce(
		(total, inner) => total + plainOutflow(inner.to, inner.data, context),
		0n
	);
}

export function walletCompletesWithdrawal(
	call: SafeCall,
	escrow: Address
): boolean {
	return plainCalls(call).some(
		({ to, data }) =>
			isAddressEqual(to, escrow) &&
			decodedCall(snapflowEscrowAbi, data)?.functionName ===
				'completeWithdrawal'
	);
}
