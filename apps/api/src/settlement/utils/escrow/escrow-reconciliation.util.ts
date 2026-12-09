/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type PayoutPin, snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import {
	type Address,
	erc20Abi,
	isAddressEqual,
	type PublicClient,
	zeroAddress,
} from 'viem';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import type { EscrowAccount } from '../../entities/escrow-account.entity';
import { chainSeconds, microUsd } from './escrow-amount.util';

export const RECONCILED_BALANCES = [
	'freeMicroUsd',
	'pendingMicroUsd',
	'hostBalanceMicroUsd',
	'frozenMicroUsd',
] as const;

export const TOTAL_HELD = 'totalHeld';

export const FEES_ACCRUED = 'feesAccrued';

export function describePayoutPinDrift(
	host: Address,
	projected: ProjectedPayoutPin,
	onChain: PayoutPin
): string {
	return `${host} payout pin: projected ${projected.payoutAddress ?? zeroAddress} pending ${projected.pendingPayoutAddress ?? zeroAddress}, on chain ${onChain.current} pending ${onChain.pending} at ${onChain.effectiveAt}`;
}

export type ReconciledBalance = (typeof RECONCILED_BALANCES)[number];

export type EscrowBalances = Record<ReconciledBalance, bigint>;

export type ProjectedEscrowAccount = Pick<
	EscrowAccount,
	| 'address'
	| ReconciledBalance
	| 'feesAccruedMicroUsd'
	| 'payoutAddress'
	| 'pendingPayoutAddress'
	| 'payoutEffectiveAt'
>;

export type ProjectedPayoutPin = Pick<
	EscrowAccount,
	'payoutAddress' | 'pendingPayoutAddress' | 'payoutEffectiveAt'
>;

export function projectedBalances(
	account: ProjectedEscrowAccount
): EscrowBalances {
	return {
		freeMicroUsd: microUsd(account.freeMicroUsd),
		pendingMicroUsd: microUsd(account.pendingMicroUsd),
		hostBalanceMicroUsd: microUsd(account.hostBalanceMicroUsd),
		frozenMicroUsd: microUsd(account.frozenMicroUsd),
	};
}

export function hasPayoutPin(pin: ProjectedPayoutPin): boolean {
	return pin.payoutAddress !== null || pin.pendingPayoutAddress !== null;
}

export function payoutPinMatches(
	projected: ProjectedPayoutPin,
	onChain: PayoutPin
): boolean {
	return (
		sameAddress(projected.payoutAddress, onChain.current) &&
		sameAddress(projected.pendingPayoutAddress, onChain.pending) &&
		(projected.payoutEffectiveAt === null
			? onChain.effectiveAt === 0n
			: chainSeconds(projected.payoutEffectiveAt) === onChain.effectiveAt)
	);
}

function sameAddress(projected: Address | null, onChain: Address): boolean {
	return projected === null
		? isAddressEqual(onChain, zeroAddress)
		: isAddressEqual(projected, onChain);
}

export function heldBalance(balances: EscrowBalances): bigint {
	return RECONCILED_BALANCES.reduce(
		(total, balance) => total + balances[balance],
		0n
	);
}

export function escrowDrift(
	subject: Address | typeof TOTAL_HELD | typeof FEES_ACCRUED,
	balance: ReconciledBalance | typeof TOTAL_HELD | typeof FEES_ACCRUED,
	projected: bigint,
	onChain: bigint
) {
	return { subject, balance, projected, onChain };
}

export type EscrowDrift = ReturnType<typeof escrowDrift>;

export function balanceDrifts(
	address: Address,
	projected: EscrowBalances,
	onChain: EscrowBalances
): EscrowDrift[] {
	return RECONCILED_BALANCES.flatMap((balance) =>
		projected[balance] === onChain[balance]
			? []
			: [escrowDrift(address, balance, projected[balance], onChain[balance])]
	);
}

function driftSize(drift: EscrowDrift): bigint {
	const difference = drift.onChain - drift.projected;
	return difference < 0n ? -difference : difference;
}

export function largestDrifts(
	drifts: readonly EscrowDrift[],
	count: number
): EscrowDrift[] {
	return [...drifts]
		.sort((left, right) =>
			Math.sign(Number(driftSize(right) - driftSize(left)))
		)
		.slice(0, count);
}

export function describeDrift(drift: EscrowDrift): string {
	return `${drift.subject} ${drift.balance}: projected ${MicroUsd.of(drift.projected).toUsd()}, on chain ${MicroUsd.of(drift.onChain).toUsd()}`;
}

export async function escrowHeldTotals(
	client: PublicClient,
	escrowAddress: Address,
	tokenAddress: Address,
	blockNumber: bigint
) {
	const [totalHeld, tokenBalance] = await Promise.all([
		client.readContract({
			address: escrowAddress,
			abi: snapflowEscrowAbi,
			functionName: 'totalHeld',
			blockNumber,
		}),
		client.readContract({
			address: tokenAddress,
			abi: erc20Abi,
			functionName: 'balanceOf',
			args: [escrowAddress],
			blockNumber,
		}),
	]);
	return { totalHeld, tokenBalance };
}
