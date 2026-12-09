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
	type WalletTransaction,
	WalletTransactionStatus,
} from '@snapflow/api-client';
import { client } from '@snapflow/api-client/client.gen';
import {
	type PasskeySigner,
	type PreparedRecoveryOwner,
	type PreparedWalletCall,
	type SafeTarget,
	type SiweSigner,
	SnapflowWalletError,
	usdcTransfer,
	WalletService,
} from '@snapflow/sdk';
import { mutationOptions } from '@tanstack/svelte-query';
import type { Address } from 'viem';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import { userWalletQueryKeys } from '#lib/api/settlement/user-wallet-queries.ts';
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

const wallets = new WalletService(client);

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

function usdcSentMessage(transaction: WalletTransaction): string {
	return transaction.status === WalletTransactionStatus.Succeeded
		? 'USDC sent'
		: 'USDC sent; confirming';
}

export function prepareUsdcSendMutationOptions() {
	return mutationOptions({
		mutationFn: walletMutationFn(
			({ usdcAddress, recipient, amount, target }: UsdcSendRequest) =>
				wallets.prepare([usdcTransfer(usdcAddress, recipient, amount)], {
					target,
				})
		),
		meta: { failure: walletFailure('The network fee could not be quoted') },
	});
}

export function sendUsdcMutationOptions() {
	return appMutationOptions({
		mutationFn: walletMutationFn(async ({ prepared, signer }: PreparedSend) =>
			settledOrQueued(await wallets.submitPrepared(prepared, signer))
		),
		meta: {
			success: usdcSentMessage,
			failure: walletFailure('The transfer failed'),
			invalidates: [...userWalletQueryKeys(), USDC_BALANCE_QUERY_KEY],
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

function recoveryAddedMessage(transaction: WalletTransaction): string {
	return transaction.status === WalletTransactionStatus.Succeeded
		? 'Recovery is active'
		: 'Recovery is being set up; confirming';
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
			success: recoveryAddedMessage,
			failure: walletFailure('Recovery could not be set up'),
			invalidates: userWalletQueryKeys(),
		},
	});
}
