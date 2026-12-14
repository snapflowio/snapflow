/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type HostWithdrawal,
	MAX_RELAY_FEE,
	snapflowEscrowAbi,
} from '@snapflow/contracts/escrow';
import {
	type Address,
	bytesToHex,
	encodeFunctionData,
	type Hex,
	maxUint8,
	maxUint64,
	maxUint128,
	maxUint256,
} from 'viem';
import type { HostSettlement } from '../../entities/host-settlement.entity';
import type { PaymentChannel } from '../../entities/payment-channel.entity';
import type { PaymentVoucher } from '../../entities/payment-voucher.entity';
import type { EscrowClaimItem } from '../../types/escrow.types';
import type { HostSettlementItem } from '../../types/host-settlement.types';
import { chainSeconds, microUsd } from '../escrow/escrow-amount.util';
import { voucherMessage } from '../vouchers/voucher-message.util';

type SettlementWithdrawal = Pick<
	HostSettlement,
	'hostAddress' | 'relayFeeMicroUsd' | 'nonce' | 'deadline'
>;

export function hostWithdrawalOf(
	settlement: SettlementWithdrawal,
	relayer: Address
): HostWithdrawal {
	return {
		host: settlement.hostAddress,
		relayer,
		relayFee: microUsd(settlement.relayFeeMicroUsd),
		nonce: BigInt(settlement.nonce),
		deadline: chainSeconds(settlement.deadline),
	};
}

export function settlementItem(
	channel: PaymentChannel,
	voucher: PaymentVoucher
): HostSettlementItem {
	return {
		paymentChannelId: channel.id,
		voucherId: voucher.id,
		maxAmountMicroUsd: (
			microUsd(voucher.cumulativeMicroUsd) - microUsd(channel.claimedMicroUsd)
		).toString(),
	};
}

export function escrowClaimItem(
	channel: PaymentChannel,
	voucher: PaymentVoucher,
	maxAmountMicroUsd: string
): EscrowClaimItem {
	if (voucher.signature === null || voucher.signerAddress === null) {
		throw new Error(`Voucher ${voucher.id} is not signed`);
	}
	return {
		voucher: voucherMessage(channel, voucher),
		signature: voucher.signature,
		signer: voucher.signerAddress,
		maxAmount: microUsd(maxAmountMicroUsd),
	};
}

export function withdrawsEarnings(relayFee: bigint): boolean {
	return relayFee > 0n;
}

export function hostSettlementCalldata(
	withdrawal: HostWithdrawal,
	signature: Hex,
	items: readonly EscrowClaimItem[]
): Hex {
	if (!withdrawsEarnings(withdrawal.relayFee)) {
		return encodeFunctionData({
			abi: snapflowEscrowAbi,
			functionName: 'claimBatch',
			args: [items],
		});
	}
	return items.length === 0
		? encodeFunctionData({
				abi: snapflowEscrowAbi,
				functionName: 'withdrawHostWithSig',
				args: [withdrawal, signature],
			})
		: encodeFunctionData({
				abi: snapflowEscrowAbi,
				functionName: 'claimBatchAndWithdraw',
				args: [items, withdrawal, signature],
			});
}

const PLACEHOLDER_BYTES = {
	ADDRESS: 20,
	WORD: 32,
	SIGNATURE: 65,
} as const;

function placeholderBytes(length: number): Hex {
	return bytesToHex(new Uint8Array(length).fill(Number(maxUint8)));
}

export function placeholderHostSettlementCalldata(claims: number): Hex {
	const address: Address = placeholderBytes(PLACEHOLDER_BYTES.ADDRESS);
	const item: EscrowClaimItem = {
		voucher: {
			customer: address,
			host: address,
			salt: placeholderBytes(PLACEHOLDER_BYTES.WORD),
			cumulativeAmount: maxUint128,
			timestamp: maxUint64,
			metadata: placeholderBytes(PLACEHOLDER_BYTES.WORD),
		},
		signature: placeholderBytes(PLACEHOLDER_BYTES.SIGNATURE),
		signer: address,
		maxAmount: maxUint128,
	};
	return hostSettlementCalldata(
		{
			host: address,
			relayer: address,
			relayFee: MAX_RELAY_FEE,
			nonce: maxUint256,
			deadline: maxUint256,
		},
		placeholderBytes(PLACEHOLDER_BYTES.SIGNATURE),
		Array.from({ length: claims }, () => item)
	);
}
