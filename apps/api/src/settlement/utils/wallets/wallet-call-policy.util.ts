/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	snapflowDepositRouterAbi,
	snapflowEscrowAbi,
} from '@snapflow/contracts/escrow';
import {
	decodeMultiSendTransactions,
	multiSendCallOnlyAbi,
	multiSendCallOnlyAddress,
	SAFE_OWNER_THRESHOLD,
	type SafeCall,
	SafeOperation,
	safeL2Abi,
} from '@snapflow/contracts/safe';
import {
	type Abi,
	type Address,
	type ContractFunctionName,
	type DecodeFunctionDataReturnType,
	decodeFunctionData,
	erc20Abi,
	type Hex,
	isAddressEqual,
	zeroAddress,
} from 'viem';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import {
	TeamWalletErrorCode,
	WALLET_TRANSACTION_LIMITS,
} from '../../constants/team-wallet.constants';
import { includesAddress, recoveryBlocks } from './wallet-recovery.util';

export interface WalletCallContext {
	safe: Address;
	usdc: Address;
	escrow: Address;
	depositRouter: Address;
	submitter: Address;
	memberSigners: readonly Address[];
	activeMemberSigners: readonly Address[];
	owners: readonly Address[];
	delegatedSigner: Address | null;
	relayer: Address;
	minimumDepositMicroUsd: bigint;
	snapflowControlled: readonly Address[];
}

export type WalletCallVerdict =
	| { allowed: true; outgoing: boolean }
	| { allowed: false; reason: string };

const ESCROW_CUSTOMER_FUNCTIONS = [
	'depositFor',
	'requestWithdrawal',
	'cancelWithdrawal',
	'completeWithdrawal',
	'authorizeSigner',
	'raiseSignerLimit',
	'lowerSignerLimit',
	'thawSigner',
	'revokeSigner',
] as const satisfies readonly ContractFunctionName<
	typeof snapflowEscrowAbi,
	'nonpayable'
>[];

const ROUTER_CUSTOMER_FUNCTIONS = [
	'setAutoTopUp',
	'disableAutoTopUp',
	'setAutoSweep',
	'disableAutoSweep',
] as const satisfies readonly ContractFunctionName<
	typeof snapflowDepositRouterAbi,
	'nonpayable'
>[];

const SAFE_OWNER_FUNCTIONS = [
	'addOwnerWithThreshold',
	'removeOwner',
	'swapOwner',
] as const satisfies readonly ContractFunctionName<
	typeof safeL2Abi,
	'nonpayable'
>[];

const ESCROW_FUNCTIONS: ReadonlySet<string> = new Set(
	ESCROW_CUSTOMER_FUNCTIONS
);
const ROUTER_FUNCTIONS: ReadonlySet<string> = new Set(
	ROUTER_CUSTOMER_FUNCTIONS
);
const OWNER_FUNCTIONS: ReadonlySet<string> = new Set(SAFE_OWNER_FUNCTIONS);

const ALLOWED = { allowed: true, outgoing: false } as const;
const OUTGOING = { allowed: true, outgoing: true } as const;

function refused(reason: string): WalletCallVerdict {
	return { allowed: false, reason };
}

export function decodedCall<const TAbi extends Abi>(
	abi: TAbi,
	data: Hex
): DecodeFunctionDataReturnType<TAbi> | null {
	try {
		return decodeFunctionData({ abi, data });
	} catch {
		return null;
	}
}

function usdcCall(data: Hex, context: WalletCallContext): WalletCallVerdict {
	const call = decodedCall(erc20Abi, data);
	switch (call?.functionName) {
		case 'transfer':
			return OUTGOING;
		case 'approve':
			return isAddressEqual(call.args[0], context.escrow) ||
				isAddressEqual(call.args[0], context.depositRouter)
				? ALLOWED
				: refused(
						'USDC may only be approved for the escrow or its deposit router'
					);
		default:
			return refused('Only USDC transfer and approve are relayed');
	}
}

function depositVerdict(
	amount: bigint,
	verdict: WalletCallVerdict,
	context: WalletCallContext
): WalletCallVerdict {
	return amount < context.minimumDepositMicroUsd
		? refused(
				`Deposits are at least ${MicroUsd.of(context.minimumDepositMicroUsd).toUsd()} USDC`
			)
		: verdict;
}

function isDelegatedSigner(
	signer: Address,
	context: WalletCallContext
): boolean {
	return (
		context.delegatedSigner !== null &&
		isAddressEqual(signer, context.delegatedSigner)
	);
}

function escrowCall(data: Hex, context: WalletCallContext): WalletCallVerdict {
	const call = decodedCall(snapflowEscrowAbi, data);
	if (!call || !ESCROW_FUNCTIONS.has(call.functionName)) {
		return refused('Only escrow customer functions are relayed');
	}
	switch (call.functionName) {
		case 'depositFor':
			return depositVerdict(
				call.args[1],
				isAddressEqual(call.args[0], context.safe) ? ALLOWED : OUTGOING,
				context
			);
		case 'authorizeSigner':
			return isDelegatedSigner(call.args[0], context) ? ALLOWED : OUTGOING;
		case 'raiseSignerLimit':
		case 'lowerSignerLimit':
			return isDelegatedSigner(call.args[0], context)
				? ALLOWED
				: refused(
						"Only the limit of Snapflow's delegated signer for this wallet is changed through the relayer"
					);
		default:
			return ALLOWED;
	}
}

function routerCall(data: Hex, context: WalletCallContext): WalletCallVerdict {
	const call = decodedCall(snapflowDepositRouterAbi, data);
	if (!call || !ROUTER_FUNCTIONS.has(call.functionName)) {
		return refused(
			'Only deposit router auto top-up and auto sweep functions are relayed'
		);
	}
	switch (call.functionName) {
		case 'setAutoTopUp':
		case 'disableAutoTopUp':
			return isAddressEqual(call.args[0], context.safe)
				? ALLOWED
				: refused('The wallet only tops up its own escrow balance');
		default:
			return ALLOWED;
	}
}

function newOwnerVerdict(
	owner: Address,
	context: WalletCallContext
): WalletCallVerdict {
	if (
		isAddressEqual(owner, zeroAddress) ||
		isAddressEqual(owner, context.safe)
	) {
		return refused('The new owner is not a valid address');
	}
	return includesAddress(context.snapflowControlled, owner)
		? refused('An address Snapflow controls never owns a wallet')
		: ALLOWED;
}

function departingOwnerVerdict(
	departing: Address,
	incoming: Address | null,
	context: WalletCallContext
): WalletCallVerdict {
	if (isAddressEqual(departing, context.submitter)) {
		return refused(
			'Your own key cannot be removed or replaced by a transaction it signs; ask another team admin'
		);
	}
	const remaining = context.owners.filter(
		(owner) =>
			!isAddressEqual(owner, departing) &&
			includesAddress(context.activeMemberSigners, owner)
	);
	const incomingMember =
		incoming !== null && includesAddress(context.activeMemberSigners, incoming);
	return remaining.length > 0 || incomingMember
		? ALLOWED
		: refused('The last team member key of the wallet cannot be removed');
}

function ownerCall(data: Hex, context: WalletCallContext): WalletCallVerdict {
	const call = decodedCall(safeL2Abi, data);
	if (!call || !OWNER_FUNCTIONS.has(call.functionName)) {
		return refused(
			'Only Safe owner management is relayed on the wallet itself'
		);
	}
	switch (call.functionName) {
		case 'addOwnerWithThreshold': {
			const [owner, threshold] = call.args;
			if (threshold !== SAFE_OWNER_THRESHOLD) {
				return refused('Owners are added with a threshold of one');
			}
			return newOwnerVerdict(owner, context);
		}
		case 'removeOwner': {
			const [, owner, threshold] = call.args;
			if (threshold !== SAFE_OWNER_THRESHOLD) {
				return refused('The threshold stays at one');
			}
			return departingOwnerVerdict(owner, null, context);
		}
		case 'swapOwner': {
			const [, oldOwner, newOwner] = call.args;
			const departing = departingOwnerVerdict(oldOwner, newOwner, context);
			return departing.allowed ? newOwnerVerdict(newOwner, context) : departing;
		}
		default:
			return refused(
				'Only Safe owner management is relayed on the wallet itself'
			);
	}
}

function plainCall(
	to: Address,
	data: Hex,
	context: WalletCallContext
): WalletCallVerdict {
	if (isAddressEqual(to, context.usdc)) return usdcCall(data, context);
	if (isAddressEqual(to, context.escrow)) return escrowCall(data, context);
	if (isAddressEqual(to, context.depositRouter)) {
		return routerCall(data, context);
	}
	if (isAddressEqual(to, context.safe)) return ownerCall(data, context);
	return refused('The target contract is not on the relay allowlist');
}

function batchCall(data: Hex, context: WalletCallContext): WalletCallVerdict {
	const call = decodedCall(multiSendCallOnlyAbi, data);
	if (!call) return refused('Only MultiSendCallOnly.multiSend is relayed');
	let calls: ReturnType<typeof decodeMultiSendTransactions>;
	try {
		calls = decodeMultiSendTransactions(call.args[0]);
	} catch {
		return refused('The MultiSend batch is malformed');
	}
	if (
		calls.length === 0 ||
		calls.length > WALLET_TRANSACTION_LIMITS.MULTI_SEND_MAX_CALLS
	) {
		return refused(
			`A batch carries 1 to ${WALLET_TRANSACTION_LIMITS.MULTI_SEND_MAX_CALLS} calls`
		);
	}
	let outgoing = false;
	for (const inner of calls) {
		if (inner.operation !== SafeOperation.CALL || inner.value !== 0n) {
			return refused('Batched calls are plain calls without ETH');
		}
		if (isAddressEqual(inner.to, context.safe)) {
			return refused('Owner changes are relayed on their own, not batched');
		}
		const verdict = plainCall(inner.to, inner.data, context);
		if (!verdict.allowed) return verdict;
		outgoing ||= verdict.outgoing;
	}
	return { allowed: true, outgoing };
}

export function walletCallVerdict(
	call: SafeCall,
	context: WalletCallContext
): WalletCallVerdict {
	if (call.value !== 0n) return refused('Relayed transactions carry no ETH');
	if (call.operation === SafeOperation.DELEGATE_CALL) {
		return isAddressEqual(call.to, multiSendCallOnlyAddress)
			? batchCall(call.data, context)
			: refused('Delegate calls only reach MultiSendCallOnly');
	}
	return plainCall(call.to, call.data, context);
}

function ownerFunctionOf(call: SafeCall, safe: Address) {
	if (call.operation !== SafeOperation.CALL || !isAddressEqual(call.to, safe)) {
		return null;
	}
	return decodedCall(safeL2Abi, call.data);
}

export function walletCallChangesOwners(
	call: SafeCall,
	safe: Address
): boolean {
	const decoded = ownerFunctionOf(call, safe);
	return decoded !== null && OWNER_FUNCTIONS.has(decoded.functionName);
}

export function walletCallNewOwners(call: SafeCall, safe: Address): Address[] {
	const decoded = ownerFunctionOf(call, safe);
	switch (decoded?.functionName) {
		case 'addOwnerWithThreshold':
			return [decoded.args[0]];
		case 'swapOwner':
			return [decoded.args[2]];
		default:
			return [];
	}
}

export interface WalletCallRefusal {
	code: TeamWalletErrorCode;
	message: string;
}

export function walletCallRefusal(
	call: SafeCall,
	context: WalletCallContext
): WalletCallRefusal | null {
	const verdict = walletCallVerdict(call, context);
	if (!verdict.allowed) {
		return {
			code: TeamWalletErrorCode.CALL_NOT_ALLOWED,
			message: verdict.reason,
		};
	}
	if (recoveryBlocks(verdict, context.owners, context.memberSigners)) {
		return {
			code: TeamWalletErrorCode.RECOVERY_OWNER_REQUIRED,
			message:
				'Add a recovery owner to the team wallet before moving USDC out of it',
		};
	}
	return null;
}
