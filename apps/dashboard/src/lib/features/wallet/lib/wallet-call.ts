/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	PublicSettlementConfig,
	WalletTransaction,
} from '@snapflow/api-client';
import {
	snapflowDepositRouterAbi,
	snapflowEscrowAbi,
} from '@snapflow/contracts/escrow';
import {
	type SafeCall,
	type SafeOperationCall,
	safeCallBatch,
	safeL2Abi,
} from '@snapflow/contracts/safe';
import {
	type Address,
	type DecodeFunctionDataReturnType,
	decodeFunctionData,
	erc20Abi,
	getAddress,
	isAddress,
	isHex,
} from 'viem';
import { unixSecondsDate } from '#lib/features/billing/lib/escrow-terms.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import {
	formatHourlyLimit,
	formatUsdcLimit,
	isUnlimitedAmount,
	UNLIMITED_AMOUNT_LABEL,
} from '#lib/utils/usd.ts';
import { sameAddress, shortAddress } from './payment-wallet.ts';

export type WalletCallContracts = Pick<
	PublicSettlementConfig,
	'escrowAddress' | 'depositRouterAddress' | 'usdcAddress'
>;

export const WalletCallDetail = {
	Amount: 'Amount',
	Limit: 'Spending limits',
	Terms: 'Terms',
	Address: 'Address',
} as const;

export type WalletCallDetail =
	(typeof WalletCallDetail)[keyof typeof WalletCallDetail];

export interface WalletCallAction {
	label: string;
	detail: string | null;
	detailLabel: WalletCallDetail;
	supporting: boolean;
}

type EscrowCall = DecodeFunctionDataReturnType<typeof snapflowEscrowAbi>;
type RouterCall = DecodeFunctionDataReturnType<typeof snapflowDepositRouterAbi>;
type TokenCall = DecodeFunctionDataReturnType<typeof erc20Abi>;
type SafeCallDecoded = DecodeFunctionDataReturnType<typeof safeL2Abi>;

const RELAYED_VALUE = 0n;
const ESCROW_CALL_LABEL = 'Escrow call';
const DEPOSIT_ROUTER_CALL_LABEL = 'Deposit router call';
const SAFE_CALL_LABEL = 'Team wallet call';
const CONTRACT_CALL_LABEL = 'Contract call';

function action(
	label: string,
	detail: string | null = null,
	detailLabel: WalletCallDetail = WalletCallDetail.Amount,
	supporting = false
): WalletCallAction {
	return { label, detail, detailLabel, supporting };
}

const ROUTER_UNLIMITED_APPROVAL = `${UNLIMITED_AMOUNT_LABEL} (only into your team balance)`;

function usd(amount: bigint): string {
	return formatUsdcLimit(amount);
}

function hourly(amount: bigint): string {
	return formatHourlyLimit(amount);
}

function routerApproval(amount: bigint): string {
	return isUnlimitedAmount(amount) ? ROUTER_UNLIMITED_APPROVAL : usd(amount);
}

function limits(hourlyCap: bigint, spendCap: bigint): string {
	return `${hourly(hourlyCap)}, ${usd(spendCap)} in total`;
}

function escrowAction(call: EscrowCall): WalletCallAction {
	switch (call.functionName) {
		case 'depositFor':
			return action('Deposit to escrow', usd(call.args[1]));
		case 'requestWithdrawal':
			return action('Request withdrawal', usd(call.args[0]));
		case 'cancelWithdrawal':
			return action('Cancel the requested withdrawal');
		case 'completeWithdrawal':
			return action('Complete the withdrawal to the team wallet');
		case 'authorizeSigner': {
			const [, scope] = call.args;
			return action(
				'Turn on automatic payments',
				`${limits(scope.hourlyCap, scope.spendCap)} until ${formatDateTime(unixSecondsDate(scope.expiry))}`,
				WalletCallDetail.Limit
			);
		}
		case 'raiseSignerLimit': {
			const [, hourlyCap, spendCap] = call.args;
			return action(
				'Raise the spending limits',
				limits(hourlyCap, spendCap),
				WalletCallDetail.Limit
			);
		}
		case 'lowerSignerLimit':
			return action(
				'Lower the hourly spending limit',
				hourly(call.args[1]),
				WalletCallDetail.Limit
			);
		case 'thawSigner':
			return action('Stop automatic payments');
		case 'revokeSigner':
			return action('Revoke the automatic payments key');
		case 'cancelPayoutChange':
			return action(
				"Cancel the machine's payout address change",
				shortAddress(call.args[0]),
				WalletCallDetail.Address
			);
		case 'withdrawHost':
			return action('Pay out earnings to your payout address');
		default:
			return action(
				ESCROW_CALL_LABEL,
				call.functionName,
				WalletCallDetail.Terms
			);
	}
}

function routerAction(call: RouterCall): WalletCallAction {
	switch (call.functionName) {
		case 'depositWithPermit':
			return action('Deposit to escrow', usd(call.args[0]));
		case 'depositWithAuthorization':
			return action('Deposit to escrow', usd(call.args[2]));
		case 'setAutoTopUp': {
			const [, amount, threshold] = call.args;
			return action(
				'Save auto top-up',
				`${usd(amount)} when below ${usd(threshold)}`,
				WalletCallDetail.Terms
			);
		}
		case 'disableAutoTopUp':
			return action('Turn off auto top-up');
		case 'setAutoSweep': {
			const [reserve, minAmount] = call.args;
			return action(
				'Move wallet USDC to your balance',
				`${usd(minAmount)} or more at a time, keeping ${usd(reserve)} for fees`,
				WalletCallDetail.Terms
			);
		}
		case 'disableAutoSweep':
			return action('Stop moving wallet USDC to your balance');
		case 'sweep':
			return action(
				'Move wallet USDC to the balance',
				shortAddress(call.args[0]),
				WalletCallDetail.Address
			);
		default:
			return action(
				DEPOSIT_ROUTER_CALL_LABEL,
				call.functionName,
				WalletCallDetail.Terms
			);
	}
}

function tokenAction(
	call: TokenCall,
	contracts: WalletCallContracts
): WalletCallAction {
	switch (call.functionName) {
		case 'transfer': {
			const [recipient, amount] = call.args;
			return action(
				`Send ${usd(amount)} USDC`,
				getAddress(recipient),
				WalletCallDetail.Address
			);
		}
		case 'approve': {
			const [spender, amount] = call.args;
			if (sameAddress(spender, contracts.escrowAddress)) {
				return action(
					'Let the escrow pull USDC',
					usd(amount),
					WalletCallDetail.Amount,
					true
				);
			}
			return sameAddress(spender, contracts.depositRouterAddress)
				? action(
						'Let the deposit router pull USDC into your balance',
						routerApproval(amount),
						WalletCallDetail.Amount,
						true
					)
				: action(`Let ${shortAddress(spender)} spend USDC`, usd(amount));
		}
		default:
			return action('USDC call', call.functionName, WalletCallDetail.Terms);
	}
}

function safeAction(call: SafeCallDecoded): WalletCallAction {
	switch (call.functionName) {
		case 'addOwnerWithThreshold':
			return action(
				'Add a key to the team wallet',
				shortAddress(call.args[0]),
				WalletCallDetail.Address
			);
		case 'removeOwner':
			return action(
				'Remove a key from the team wallet',
				shortAddress(call.args[1]),
				WalletCallDetail.Address
			);
		case 'swapOwner':
			return action(
				'Replace a key on the team wallet',
				shortAddress(call.args[2]),
				WalletCallDetail.Address
			);
		default:
			return action(SAFE_CALL_LABEL, call.functionName, WalletCallDetail.Terms);
	}
}

function ownCallAction(call: SafeOperationCall): WalletCallAction {
	try {
		return safeAction(decodeFunctionData({ abi: safeL2Abi, data: call.data }));
	} catch {
		return action(
			CONTRACT_CALL_LABEL,
			shortAddress(call.to),
			WalletCallDetail.Address
		);
	}
}

function callAction(
	call: SafeOperationCall,
	contracts: WalletCallContracts
): WalletCallAction {
	try {
		if (sameAddress(call.to, contracts.escrowAddress)) {
			return escrowAction(
				decodeFunctionData({ abi: snapflowEscrowAbi, data: call.data })
			);
		}
		if (sameAddress(call.to, contracts.depositRouterAddress)) {
			return routerAction(
				decodeFunctionData({ abi: snapflowDepositRouterAbi, data: call.data })
			);
		}
		if (sameAddress(call.to, contracts.usdcAddress)) {
			return tokenAction(
				decodeFunctionData({ abi: erc20Abi, data: call.data }),
				contracts
			);
		}
	} catch {
		return action(
			CONTRACT_CALL_LABEL,
			shortAddress(call.to),
			WalletCallDetail.Address
		);
	}
	return ownCallAction(call);
}

function userCalls(
	calls: readonly SafeOperationCall[],
	contracts: WalletCallContracts
): readonly SafeOperationCall[] {
	const fee = calls.at(-1);
	return calls.length > 1 && fee && sameAddress(fee.to, contracts.usdcAddress)
		? calls.slice(0, -1)
		: calls;
}

function batchedUserCalls(
	call: SafeCall,
	contracts: WalletCallContracts
): readonly SafeOperationCall[] {
	try {
		return userCalls(safeCallBatch(call), contracts);
	} catch {
		return [];
	}
}

export function walletCallActions(
	call: SafeCall,
	contracts: WalletCallContracts
): WalletCallAction[] {
	return batchedUserCalls(call, contracts).map((each) =>
		callAction(each, contracts)
	);
}

function transferRecipient(
	call: SafeOperationCall,
	contracts: WalletCallContracts
): Address[] {
	if (!sameAddress(call.to, contracts.usdcAddress)) return [];
	try {
		const decoded = decodeFunctionData({ abi: erc20Abi, data: call.data });
		return decoded.functionName === 'transfer' ? [decoded.args[0]] : [];
	} catch {
		return [];
	}
}

export function walletTransferRecipients(
	transactions: readonly WalletTransaction[],
	contracts: WalletCallContracts
): Address[] {
	return transactions.flatMap((transaction) => {
		const call = walletTransactionCall(transaction);
		return call
			? batchedUserCalls(call, contracts).flatMap((each) =>
					transferRecipient(each, contracts)
				)
			: [];
	});
}

export function walletTransactionCall(
	transaction: Pick<WalletTransaction, 'to' | 'data' | 'operation'>
): SafeCall | null {
	const { to, data, operation } = transaction;
	if (!(isAddress(to) && isHex(data))) return null;
	return { to: getAddress(to), value: RELAYED_VALUE, data, operation };
}

export function walletCallSummary(
	actions: readonly WalletCallAction[]
): string | null {
	const primary = actions.filter((each) => !each.supporting);
	const shown = primary.length > 0 ? primary : actions;
	if (shown.length === 0) return null;
	return shown
		.map((each) => (each.detail ? `${each.label}: ${each.detail}` : each.label))
		.join(', ');
}
