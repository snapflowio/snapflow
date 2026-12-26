/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { PayoutPin } from '@snapflow/contracts/payouts';
import { type Address, isAddressEqual, zeroAddress } from 'viem';
import {
	BILLING_LEDGER_NORMAL_SIDE,
	BillingLedgerAccountCode,
	BillingLedgerOwnerKind,
} from '../../../billing/constants/billing.constants';
import type { LedgerAccountBalance } from '../../../billing/queries/ledger-balance.query';
import type { BillingLedgerPosting } from '../../../billing/services/ledger/billing-ledger.service';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import type { EscrowAccount } from '../../entities/escrow/escrow-account.entity';
import type { SupplierAccount } from '../../entities/payouts/supplier-account.entity';
import { chainSeconds, microUsd } from './escrow-amount.util';

export const RECONCILED_BALANCES = ['freeMicroUsd', 'pendingMicroUsd'] as const;

export const RECONCILED_LEDGER_ACCOUNTS = [
	BillingLedgerAccountCode.ESCROW_CUSTOMER_FREE,
	BillingLedgerAccountCode.ESCROW_CUSTOMER_PENDING,
	BillingLedgerAccountCode.SUPPLIER_POSTED,
	BillingLedgerAccountCode.PAYOUTS_POOL,
] as const;

export const SettlementTotal = {
	ESCROW_TOTAL_HELD: 'escrow totalHeld',
	ESCROW_TOKEN_BALANCE: 'escrow USDC balance',
	LEDGER_CUSTOMER_ESCROW: 'ledger escrow_customer_*',
	LEDGER_SUPPLIER_POSTED: 'ledger supplier_posted',
	LEDGER_PAYOUTS_POOL: 'ledger payouts_pool',
	PAYOUTS_OUTSTANDING: 'payouts outstanding',
	PAYOUTS_TOKEN_BALANCE: 'payouts USDC balance',
	BLOCKED_PROPERTY_RECORDED_SHORT:
		'less than the executed transfers minus all releases',
	BLOCKED_PROPERTY_RECORDED_SURPLUS:
		'more than all transfers minus the executed releases',
	BLOCKED_PROPERTY_SAFE_BALANCE: 'Blocked Property Safe USDC balance',
} as const;

type ReconciledBalance = (typeof RECONCILED_BALANCES)[number];

export type EscrowBalances = Record<ReconciledBalance, bigint>;

export type ProjectedEscrowAccount = Pick<
	EscrowAccount,
	'address' | ReconciledBalance
>;

export type ProjectedSupplierAccount = Pick<
	SupplierAccount,
	| 'hostAddress'
	| 'hostOrganizationId'
	| 'payoutAddress'
	| 'pendingPayoutAddress'
	| 'pendingEffectiveAt'
>;

export interface SettlementDrift {
	subject: string;
	balance: string;
	projected: bigint;
	onChain: bigint;
}

export interface LedgerTotals {
	customerEscrow: bigint;
	supplierPosted: bigint;
	payoutsPool: bigint;
}

export function projectedBalances(
	account: ProjectedEscrowAccount
): EscrowBalances {
	return {
		freeMicroUsd: microUsd(account.freeMicroUsd),
		pendingMicroUsd: microUsd(account.pendingMicroUsd),
	};
}

export function heldBalance(balances: EscrowBalances): bigint {
	return RECONCILED_BALANCES.reduce(
		(total, balance) => total + balances[balance],
		0n
	);
}

export function settlementDrift(
	subject: string,
	balance: string,
	projected: bigint,
	onChain: bigint
): SettlementDrift[] {
	return projected === onChain
		? []
		: [{ subject, balance, projected, onChain }];
}

export function balanceDrifts(
	address: Address,
	projected: EscrowBalances,
	onChain: EscrowBalances
): SettlementDrift[] {
	return RECONCILED_BALANCES.flatMap((balance) =>
		settlementDrift(address, balance, projected[balance], onChain[balance])
	);
}

function ledgerAmount(
	accountCode: BillingLedgerAccountCode,
	ownerKind: BillingLedgerOwnerKind
): keyof LedgerTotals | null {
	switch (accountCode) {
		case BillingLedgerAccountCode.ESCROW_CUSTOMER_FREE:
		case BillingLedgerAccountCode.ESCROW_CUSTOMER_PENDING:
			return ownerKind === BillingLedgerOwnerKind.ORGANIZATION
				? 'customerEscrow'
				: null;
		case BillingLedgerAccountCode.SUPPLIER_POSTED:
			return 'supplierPosted';
		case BillingLedgerAccountCode.PAYOUTS_POOL:
			return 'payoutsPool';
		default:
			return null;
	}
}

export function ledgerTotals(
	posted: readonly LedgerAccountBalance[],
	unposted: readonly BillingLedgerPosting[]
): LedgerTotals {
	const totals: LedgerTotals = {
		customerEscrow: 0n,
		supplierPosted: 0n,
		payoutsPool: 0n,
	};
	for (const { accountCode, ownerKind, balance } of posted) {
		const total = ledgerAmount(accountCode, ownerKind);
		if (total) totals[total] += balance.toBigInt();
	}
	for (const posting of unposted) {
		for (const { account, side, amount } of posting.entries) {
			const total = ledgerAmount(account.accountCode, account.ownerKind);
			if (!total) continue;
			totals[total] +=
				side === BILLING_LEDGER_NORMAL_SIDE[account.accountCode]
					? BigInt(amount)
					: -BigInt(amount);
		}
	}
	return totals;
}

export function hasPayoutPin(pin: ProjectedSupplierAccount): boolean {
	return pin.payoutAddress !== null || pin.pendingPayoutAddress !== null;
}

function sameAddress(projected: Address | null, onChain: Address): boolean {
	return projected === null
		? isAddressEqual(onChain, zeroAddress)
		: isAddressEqual(projected, onChain);
}

export function payoutPinMatches(
	projected: ProjectedSupplierAccount,
	onChain: PayoutPin
): boolean {
	return (
		sameAddress(projected.payoutAddress, onChain.current) &&
		sameAddress(projected.pendingPayoutAddress, onChain.pending) &&
		(projected.pendingEffectiveAt === null
			? onChain.effectiveAt === 0n
			: chainSeconds(projected.pendingEffectiveAt) === onChain.effectiveAt)
	);
}

export function describePayoutPinDrift(
	projected: ProjectedSupplierAccount,
	onChain: PayoutPin
): string {
	return `${projected.hostAddress} payout pin: projected ${projected.payoutAddress ?? zeroAddress} pending ${projected.pendingPayoutAddress ?? zeroAddress}, on chain ${onChain.current} pending ${onChain.pending} at ${onChain.effectiveAt}`;
}

function driftSize(drift: SettlementDrift): bigint {
	const difference = drift.onChain - drift.projected;
	return difference < 0n ? -difference : difference;
}

export function largestDrifts(
	drifts: readonly SettlementDrift[],
	count: number
): SettlementDrift[] {
	return [...drifts]
		.sort((left, right) =>
			Math.sign(Number(driftSize(right) - driftSize(left)))
		)
		.slice(0, count);
}

export function describeDrift(drift: SettlementDrift): string {
	return `${drift.subject} ${drift.balance}: projected ${MicroUsd.of(drift.projected).toUsd()}, on chain ${MicroUsd.of(drift.onChain).toUsd()}`;
}
