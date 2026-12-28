/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
	addRecoveryOwner,
	createRecoveryOwnerSiweNonce,
	createTeamWallet,
	getTeamWallet,
	getTeamWalletTransaction,
	listTeamWalletTransactions,
	type PreparedWalletTransaction,
	prepareRecoveryOwner,
	prepareTeamWalletOwnerChange,
	prepareTeamWalletTransaction,
	type RecoveryOwner,
	RecoveryOwnerKind,
	requestTeamWalletOwner,
	type SiweProof,
	submitTeamWalletTransaction,
	type TeamWallet,
	type TeamWalletOwner,
	type WalletTransaction,
	WalletTransactionStatus,
} from '@snapflow/api-client';
import type { SafeCall } from '@snapflow/contracts/safe';
import { getAddress, type Hash, isAddressEqual, isHash } from 'viem';
import { ApiResource, type RequestOptions } from '../core/api-resource';
import {
	EscrowTransactionOutcome,
	SnapflowEscrowError,
} from '../errors/settlement-error';
import {
	SnapflowTimeoutError,
	SnapflowValidationError,
} from '../errors/snapflow-error';
import {
	SnapflowWalletCancelledError,
	SnapflowWalletError,
} from '../errors/wallet-error';
import type {
	EscrowExecutor,
	EscrowPublicClient,
} from '../settlement/escrow-transaction';
import { abortableDelay } from '../utils/async';
import { waitForState } from '../utils/state-wait';
import { NO_TIMEOUT_SECONDS } from '../utils/timeout';
import { ownerChangeCall } from './owner-change';
import { type PasskeySigner, signWithPasskey } from './passkey-signer';
import { type SiweSigner, siweProof } from './payment-wallet-service';
import { recoveryOwnerCall } from './recovery-owner';
import { safeExecutor } from './safe-executor';
import {
	assertPreparedFor,
	type ContractCall,
	type SafeTarget,
	safeCallOf,
	type VerifiedWalletTransaction,
	verifiedWalletTransaction,
	type WalletFeeLimits,
} from './wallet-call';

export const DEFAULT_WALLET_POLL_INTERVAL_MILLISECONDS = 2_000;

export interface WalletTransactionWaitOptions {
	pollIntervalMilliseconds?: number;
	signal?: AbortSignal;
}

export interface WalletSubmitOptions extends WalletFeeLimits {
	target?: SafeTarget;
}

export interface RecoveryOwnerOptions extends WalletSubmitOptions {
	ownerWallet?: SiweSigner;
}

export type WalletExecuteOptions = WalletSubmitOptions &
	WalletTransactionWaitOptions;

export interface PreparedWalletCall {
	nonce: string;
	transaction: VerifiedWalletTransaction;
}

export type WalletFeeConfirmation = (
	prepared: PreparedWalletCall
) => Promise<boolean>;

export type WalletTransactionListener = (
	transaction: WalletTransaction
) => void;

export interface EscrowExecutorOptions extends WalletTransactionWaitOptions {
	confirmFee?: WalletFeeConfirmation;
	onSubmitted?: WalletTransactionListener;
}

export interface PreparedRecoveryOwner extends PreparedWalletCall {
	owner: RecoveryOwner;
}

const SETTLED_STATUSES: ReadonlySet<WalletTransactionStatus> = new Set([
	WalletTransactionStatus.Succeeded,
	WalletTransactionStatus.Failed,
]);

function settledHash(transaction: WalletTransaction): Hash {
	if (!(transaction.transactionHash && isHash(transaction.transactionHash))) {
		throw new SnapflowWalletError(
			`Wallet transaction ${transaction.id} settled without a chain transaction`,
			transaction
		);
	}
	return transaction.transactionHash;
}

function verifiedTransaction(
	prepared: PreparedWalletTransaction,
	call: SafeCall,
	{ target, ...limits }: WalletSubmitOptions
): VerifiedWalletTransaction {
	if (target) assertPreparedFor(prepared, target);
	return verifiedWalletTransaction(prepared, call, limits);
}

export class WalletService extends ApiResource {
	public get(options?: RequestOptions): Promise<TeamWallet> {
		return this.request(getTeamWallet, {}, options);
	}

	public create(options?: RequestOptions): Promise<TeamWallet> {
		return this.request(createTeamWallet, {}, options);
	}

	public requestKey(
		passkeyId?: string,
		options?: RequestOptions
	): Promise<TeamWalletOwner> {
		return this.request(
			requestTeamWalletOwner,
			{ body: { passkeyId } },
			options
		);
	}

	public transactions(options?: RequestOptions): Promise<WalletTransaction[]> {
		return this.request(listTeamWalletTransactions, {}, options);
	}

	public transaction(
		transactionId: string,
		options?: RequestOptions
	): Promise<WalletTransaction> {
		return this.request(
			getTeamWalletTransaction,
			{ path: { transactionId } },
			options
		);
	}

	public async prepare(
		calls: readonly ContractCall[],
		options: WalletSubmitOptions = {},
		request?: RequestOptions
	): Promise<PreparedWalletCall> {
		const call = safeCallOf(calls);
		const prepared = await this.request(
			prepareTeamWalletTransaction,
			{ body: { to: call.to, data: call.data, operation: call.operation } },
			request
		);
		return {
			nonce: prepared.nonce,
			transaction: verifiedTransaction(prepared, call, options),
		};
	}

	public async submitPrepared(
		prepared: PreparedWalletCall,
		signer: PasskeySigner,
		request?: RequestOptions
	): Promise<WalletTransaction> {
		const { transaction, nonce } = prepared;
		const { signature, passkeyId } = await signWithPasskey(
			signer,
			transaction.safeTxHash
		);
		return this.request(
			submitTeamWalletTransaction,
			{
				body: {
					to: transaction.call.to,
					data: transaction.call.data,
					operation: transaction.call.operation,
					nonce,
					signature,
					signingPasskeyId: passkeyId,
				},
			},
			request
		);
	}

	public async submit(
		calls: readonly ContractCall[],
		signer: PasskeySigner,
		options: WalletSubmitOptions = {},
		request?: RequestOptions
	): Promise<WalletTransaction> {
		return this.submitPrepared(
			await this.prepare(calls, options, request),
			signer,
			request
		);
	}

	public async waitForTransaction(
		transactionId: string,
		options: WalletTransactionWaitOptions = {}
	): Promise<WalletTransaction> {
		const interval =
			options.pollIntervalMilliseconds ??
			DEFAULT_WALLET_POLL_INTERVAL_MILLISECONDS;
		if (!(interval > 0)) {
			throw new SnapflowValidationError('The poll interval must be positive');
		}
		let transaction!: WalletTransaction;
		await waitForState({
			isPending: () =>
				!transaction || !SETTLED_STATUSES.has(transaction.status),
			awaitChange: async (deadline, requestSignal) => {
				transaction = await this.transaction(transactionId, {
					signal: requestSignal,
				});
				if (SETTLED_STATUSES.has(transaction.status)) return;
				await abortableDelay(
					Math.min(interval, deadline.remainingMilliseconds() ?? interval),
					options.signal
				);
			},
			failure: () =>
				transaction && transaction.status === WalletTransactionStatus.Failed
					? new SnapflowWalletError(
							`Wallet transaction ${transactionId} failed: ${transaction.error ?? 'reverted'}`,
							transaction
						)
					: undefined,
			timeoutError: () =>
				new SnapflowTimeoutError(
					`Wallet transaction ${transactionId} did not settle`
				),
			timeoutSeconds: NO_TIMEOUT_SECONDS,
			signal: options.signal,
		});
		return transaction;
	}

	public async execute(
		calls: readonly ContractCall[],
		signer: PasskeySigner,
		options: WalletExecuteOptions = {}
	): Promise<WalletTransaction> {
		const queued = await this.submit(calls, signer, options, {
			signal: options.signal,
		});
		return this.waitForTransaction(queued.id, options);
	}

	public async executePrepared(
		prepared: PreparedWalletCall,
		signer: PasskeySigner,
		options: WalletTransactionWaitOptions = {}
	): Promise<WalletTransaction> {
		const queued = await this.submitPrepared(prepared, signer, {
			signal: options.signal,
		});
		return this.waitForTransaction(queued.id, options);
	}

	public async prepareOwnerChange(
		owner: TeamWalletOwner,
		options: WalletSubmitOptions = {},
		request?: RequestOptions
	): Promise<PreparedWalletCall> {
		const prepared = await this.request(
			prepareTeamWalletOwnerChange,
			{ path: { ownerId: owner.id }, body: {} },
			request
		);
		return {
			nonce: prepared.nonce,
			transaction: verifiedTransaction(
				prepared,
				ownerChangeCall(prepared, owner),
				options
			),
		};
	}

	public async prepareRecoveryOwner(
		owner: RecoveryOwner,
		options: WalletSubmitOptions = {},
		request?: RequestOptions
	): Promise<PreparedRecoveryOwner> {
		const prepared = await this.request(
			prepareRecoveryOwner,
			{ body: owner },
			request
		);
		return {
			owner,
			nonce: prepared.nonce,
			transaction: verifiedTransaction(
				prepared,
				recoveryOwnerCall(prepared, owner),
				options
			),
		};
	}

	public async addPreparedRecoveryOwner(
		prepared: PreparedRecoveryOwner,
		signer: PasskeySigner,
		ownerWallet?: SiweSigner,
		request?: RequestOptions
	): Promise<WalletTransaction> {
		const { owner, nonce, transaction } = prepared;
		const ownerProof = await this.recoveryOwnerProof(
			owner,
			ownerWallet,
			request
		);
		const { signature, passkeyId } = await signWithPasskey(
			signer,
			transaction.safeTxHash
		);
		return this.request(
			addRecoveryOwner,
			{
				body: {
					...owner,
					nonce,
					feeMicroUsd: transaction.feeMicroUsd.toString(),
					signature,
					signingPasskeyId: passkeyId,
					ownerProof,
				},
			},
			request
		);
	}

	public async addRecoveryOwner(
		owner: RecoveryOwner,
		signer: PasskeySigner,
		{ ownerWallet, ...options }: RecoveryOwnerOptions = {},
		request?: RequestOptions
	): Promise<WalletTransaction> {
		return this.addPreparedRecoveryOwner(
			await this.prepareRecoveryOwner(owner, options, request),
			signer,
			ownerWallet,
			request
		);
	}

	private async recoveryOwnerProof(
		owner: RecoveryOwner,
		wallet: SiweSigner | undefined,
		request: RequestOptions | undefined
	): Promise<SiweProof | undefined> {
		if (owner.kind !== RecoveryOwnerKind.Wallet) return undefined;
		if (
			!wallet ||
			!isAddressEqual(wallet.account.address, getAddress(owner.address))
		) {
			throw new SnapflowValidationError(
				'An existing wallet recovery owner must sign with that wallet to prove you control it'
			);
		}
		const nonce = await this.request(createRecoveryOwnerSiweNonce, {}, request);
		return siweProof(nonce, wallet);
	}

	public async escrowExecutor(
		signer: PasskeySigner,
		publicClient: EscrowPublicClient,
		{ confirmFee, onSubmitted, ...options }: EscrowExecutorOptions = {}
	): Promise<EscrowExecutor> {
		const request = { signal: options.signal };
		const wallet = await this.get(request);
		if (wallet.chainId !== publicClient.chain.id) {
			throw new SnapflowValidationError(
				`The wallet is on chain ${wallet.chainId} but the public client on ${publicClient.chain.id}`
			);
		}
		return safeExecutor({
			safeAddress: getAddress(wallet.safeAddress),
			chainId: wallet.chainId,
			publicClient,
			relay: async (calls) => {
				const prepared = await this.prepare(calls, { target: wallet }, request);
				const approval: Promise<boolean> = confirmFee
					? confirmFee(prepared)
					: Promise.resolve(true);
				if (!(await approval)) throw new SnapflowWalletCancelledError();
				const queued = await this.submitPrepared(prepared, signer, request);
				onSubmitted?.(queued);
				return settledHash(await this.waitForRelay(queued.id, options));
			},
		});
	}

	private async waitForRelay(
		transactionId: string,
		options: WalletTransactionWaitOptions
	): Promise<WalletTransaction> {
		try {
			return await this.waitForTransaction(transactionId, options);
		} catch (error) {
			if (error instanceof SnapflowWalletError) throw error;
			throw new SnapflowEscrowError(
				`Wallet transaction ${transactionId} was submitted, but its result could not be confirmed`,
				{
					transactionOutcome: EscrowTransactionOutcome.Unconfirmed,
					walletTransactionId: transactionId,
				},
				error
			);
		}
	}
}
