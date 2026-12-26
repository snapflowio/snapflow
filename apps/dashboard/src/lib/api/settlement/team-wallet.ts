/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type RecoveryOwner,
	type TeamWalletOwner,
	TeamWalletOwnerStatus,
	type WalletTransaction,
	WalletTransactionStatus,
} from '@snapflow/api-client';
import {
	type ContractCall,
	type PasskeySigner,
	type PreparedRecoveryOwner,
	type PreparedWalletCall,
	type SafeTarget,
	type SiweSigner,
	SnapflowWalletCancelledError,
	SnapflowWalletError,
	usdcTransfer,
	type WalletFeeConfirmation,
	WalletService,
} from '@snapflow/sdk';
import { mutationOptions } from '@tanstack/svelte-query';
import type { Address } from 'viem';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import {
	ESCROW_WITHDRAWAL_COMPLETE_MUTATION_KEY,
	escrowQueryKeys,
} from '#lib/api/settlement/escrow.ts';
import { sdkContext } from '#lib/api/settlement/sdk-context.ts';
import { teamWalletQueryKeys } from '#lib/api/settlement/team-wallet-queries.ts';
import { USDC_BALANCE_QUERY_KEY } from '#lib/integrations/wallet/usdc-balance.ts';
import {
	walletFailure,
	walletMutationFn,
} from '#lib/integrations/wallet/wallet-error.ts';

export interface WalletSigning {
	signer: PasskeySigner;
	target: SafeTarget;
}

interface UsdcSendRequest {
	target: SafeTarget;
	usdcAddress: Address;
	recipient: Address;
	amount: bigint;
	before?: readonly ContractCall[];
}

interface PreparedSend {
	prepared: PreparedWalletCall;
	signer: PasskeySigner;
}

interface RecoveryOwnerRequest {
	owner: RecoveryOwner;
	target: SafeTarget;
}

interface PreparedRecoveryOwnerChange {
	prepared: PreparedRecoveryOwner;
	signer: PasskeySigner;
	ownerWallet?: SiweSigner;
}

interface OwnerChange {
	owner: TeamWalletOwner;
	signing: WalletSigning;
	confirmFee: WalletFeeConfirmation;
}

const USDC_SEND_MUTATION_KEY = ['team-wallet', 'send-usdc'] as const;

const wallets = new WalletService(sdkContext);

async function settledOrQueued(
	queued: WalletTransaction
): Promise<WalletTransaction> {
	try {
		return await wallets.waitForTransaction(queued.id);
	} catch (error) {
		if (error instanceof SnapflowWalletError) throw error;
		return queued;
	}
}

function settledMessage(
	settled: string,
	queued: string
): (transaction: unknown) => string {
	return (transaction) =>
		typeof transaction === 'object' &&
		transaction !== null &&
		'status' in transaction &&
		transaction.status === WalletTransactionStatus.Succeeded
			? settled
			: queued;
}

export function prepareUsdcSendMutationOptions() {
	return mutationOptions({
		mutationFn: walletMutationFn(
			({ usdcAddress, recipient, amount, target, before }: UsdcSendRequest) =>
				wallets.prepare(
					[...(before ?? []), usdcTransfer(usdcAddress, recipient, amount)],
					{ target }
				)
		),
		meta: { failure: walletFailure('The network fee could not be quoted') },
	});
}

export function sendUsdcMutationOptions(completesWithdrawal = false) {
	return mutationOptions({
		mutationKey: completesWithdrawal
			? ESCROW_WITHDRAWAL_COMPLETE_MUTATION_KEY
			: USDC_SEND_MUTATION_KEY,
		mutationFn: walletMutationFn(async ({ prepared, signer }: PreparedSend) =>
			settledOrQueued(await wallets.submitPrepared(prepared, signer))
		),
		meta: {
			success: completesWithdrawal
				? settledMessage('Withdrawal sent', 'Withdrawal sent; confirming')
				: settledMessage('USDC sent', 'USDC sent; confirming'),
			failure: walletFailure(
				completesWithdrawal
					? 'The withdrawal could not be completed'
					: 'The transfer failed'
			),
			invalidates: [
				...teamWalletQueryKeys(),
				...escrowQueryKeys(),
				USDC_BALANCE_QUERY_KEY,
			],
		},
	});
}

export function prepareRecoveryOwnerMutationOptions() {
	return mutationOptions({
		mutationFn: walletMutationFn(({ owner, target }: RecoveryOwnerRequest) =>
			wallets.prepareRecoveryOwner(owner, { target })
		),
		meta: { failure: walletFailure('The network fee could not be quoted') },
	});
}

export function addRecoveryOwnerMutationOptions() {
	return appMutationOptions({
		mutationFn: walletMutationFn(
			async ({ prepared, signer, ownerWallet }: PreparedRecoveryOwnerChange) =>
				settledOrQueued(
					await wallets.addPreparedRecoveryOwner(prepared, signer, ownerWallet)
				)
		),
		meta: {
			success: settledMessage(
				'Recovery is active',
				'Recovery is being set up; confirming'
			),
			failure: walletFailure('Recovery could not be set up'),
			invalidates: teamWalletQueryKeys(),
		},
	});
}

async function changeOwner({
	owner,
	signing,
	confirmFee,
}: OwnerChange): Promise<WalletTransaction> {
	const prepared = await wallets.prepareOwnerChange(owner, {
		target: signing.target,
	});
	if (!(await confirmFee(prepared))) throw new SnapflowWalletCancelledError();
	return settledOrQueued(
		await wallets.submitPrepared(prepared, signing.signer)
	);
}

export function changeTeamWalletOwnerMutationOptions() {
	return appMutationOptions({
		mutationFn: walletMutationFn(changeOwner),
		meta: {
			success: (transaction: WalletTransaction, { owner }: OwnerChange) => {
				const message =
					owner.status === TeamWalletOwnerStatus.PendingAdd
						? settledMessage('Key approved', 'Key approval sent; confirming')
						: settledMessage('Key removed', 'Key removal sent; confirming');
				return message(transaction);
			},
			failure: walletFailure('The key change failed'),
			invalidates: teamWalletQueryKeys(),
		},
	});
}
