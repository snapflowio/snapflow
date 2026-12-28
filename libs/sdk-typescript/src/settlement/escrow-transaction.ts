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
	type Abi,
	type Account,
	type Address,
	BaseError,
	BundleFailedError,
	type Chain,
	decodeFunctionData,
	getContractError,
	type Hash,
	type Hex,
	MethodNotFoundRpcError,
	type PublicClient,
	type ReplacementReason,
	type TransactionReceipt,
	type Transport,
	UnauthorizedProviderError,
	UnknownBundleIdError,
	UnsupportedProviderMethodError,
	type WaitForCallsStatusReturnType,
	type WalletClient,
} from 'viem';
import {
	EscrowTransactionOutcome,
	SnapflowEscrowError,
	toEscrowError,
} from '../errors/settlement-error';
import { SnapflowValidationError } from '../errors/snapflow-error';
import { abortableDelay } from '../utils/async';

export type EscrowWalletClient = WalletClient<Transport, Chain, Account>;

export type EscrowPublicClient = PublicClient<Transport, Chain>;

export interface EscrowClients {
	walletClient: EscrowWalletClient;
	publicClient: EscrowPublicClient;
}

export interface EscrowStep {
	to: Address;
	data: Hex;
	abi: Abi;
}

export interface EscrowExecutor {
	readonly account: Address;
	readonly chainId: number;
	execute(steps: readonly EscrowStep[]): Promise<TransactionReceipt[]>;
}

export interface EscrowExecutorClients {
	executor: EscrowExecutor;
	publicClient: EscrowPublicClient;
}

const SUCCESSFUL_RECEIPT_STATUS = 'success';
const WITHOUT_TIMEOUT = 0;
const WITHOUT_CACHE = 0;
const SAME_CALL_REPLACEMENT: ReplacementReason = 'repriced';
const MAX_STALLED_RECEIPT_FAILURES = 5;
const RECEIPT_RETRY_INITIAL_MILLISECONDS = 1_000;
const RECEIPT_RETRY_FACTOR = 2;
const RECEIPT_RETRY_MAXIMUM_MILLISECONDS = 30_000;

const FINAL_BUNDLE_ERRORS = [
	UnknownBundleIdError,
	UnauthorizedProviderError,
	UnsupportedProviderMethodError,
	MethodNotFoundRpcError,
] as const;

const ATOMIC_BATCH_STATUSES: ReadonlySet<string> = new Set([
	'supported',
	'ready',
]);

export async function readChain<T>(read: () => Promise<T>): Promise<T> {
	try {
		return await read();
	} catch (error) {
		throw toEscrowError(error);
	}
}

export async function confirmTransaction(
	publicClient: EscrowPublicClient,
	send: () => Promise<Hash>,
	functionName?: string
): Promise<TransactionReceipt> {
	const hash = await readChain(send);
	const receipt = await waitForReceipt(publicClient, hash, functionName);
	if (receipt.status !== SUCCESSFUL_RECEIPT_STATUS) {
		throw new SnapflowEscrowError(`Transaction ${hash} reverted`, {
			transactionHash: hash,
			transactionOutcome: EscrowTransactionOutcome.Reverted,
			functionName,
		});
	}
	return receipt;
}

async function waitForReceipt(
	publicClient: EscrowPublicClient,
	hash: Hash,
	functionName: string | undefined
): Promise<TransactionReceipt> {
	try {
		return await waitWhileChainAdvances(
			publicClient,
			() => waitForSameCallReceipt(publicClient, hash, functionName),
			(cause) =>
				new SnapflowEscrowError(
					`Transaction ${hash} was sent, but its receipt could not be confirmed: ${cause.shortMessage}`,
					{
						transactionHash: hash,
						transactionOutcome: EscrowTransactionOutcome.Unconfirmed,
						functionName,
					},
					cause
				)
		);
	} catch (error) {
		throw toEscrowError(error, hash);
	}
}

async function waitWhileChainAdvances<T>(
	publicClient: EscrowPublicClient,
	wait: () => Promise<T>,
	unconfirmed: (cause: BaseError) => SnapflowEscrowError
): Promise<T> {
	const progress: ChainProgress = { stalledFailures: 0 };
	for (let attempt = 1; ; attempt++) {
		try {
			return await wait();
		} catch (error) {
			if (!(error instanceof BaseError)) {
				throw error;
			}
			if (await chainStalled(publicClient, progress)) {
				throw unconfirmed(error);
			}
			await abortableDelay(receiptRetryDelay(attempt));
		}
	}
}

function unconfirmedBundle(id: string, cause: BaseError): SnapflowEscrowError {
	return new SnapflowEscrowError(
		`Call bundle ${id} was sent, but its status could not be confirmed: ${cause.shortMessage}`,
		{ transactionOutcome: EscrowTransactionOutcome.Unconfirmed },
		cause
	);
}

function isFinalBundleError(error: BaseError): boolean {
	return (
		error.walk((cause) =>
			FINAL_BUNDLE_ERRORS.some((final) => cause instanceof final)
		) !== null
	);
}

async function waitForCallBundle(
	walletClient: EscrowWalletClient,
	id: string
): Promise<WaitForCallsStatusReturnType> {
	try {
		return await walletClient.waitForCallsStatus({
			id,
			throwOnFailure: true,
			timeout: WITHOUT_TIMEOUT,
		});
	} catch (error) {
		if (error instanceof BundleFailedError) {
			throw toEscrowError(error);
		}
		if (error instanceof BaseError && isFinalBundleError(error)) {
			throw unconfirmedBundle(id, error);
		}
		throw error;
	}
}

async function waitForSameCallReceipt(
	publicClient: EscrowPublicClient,
	hash: Hash,
	functionName: string | undefined
): Promise<TransactionReceipt> {
	const observed: { replacement?: ReplacementReason } = {};
	const receipt = await publicClient.waitForTransactionReceipt({
		hash,
		timeout: WITHOUT_TIMEOUT,
		onReplaced: ({ reason }) => {
			observed.replacement = reason;
		},
	});
	const { replacement = SAME_CALL_REPLACEMENT } = observed;
	if (replacement !== SAME_CALL_REPLACEMENT) {
		throw new SnapflowEscrowError(
			`Transaction ${hash} was ${replacement} by ${receipt.transactionHash}`,
			{
				transactionHash: hash,
				transactionOutcome: EscrowTransactionOutcome.Replaced,
				functionName,
			}
		);
	}
	return receipt;
}

interface ChainProgress {
	stalledFailures: number;
	lastBlock?: bigint;
}

async function chainStalled(
	publicClient: EscrowPublicClient,
	progress: ChainProgress
): Promise<boolean> {
	const block = await latestBlock(publicClient);
	const advanced =
		block !== undefined &&
		(progress.lastBlock === undefined || block > progress.lastBlock);
	progress.stalledFailures = advanced ? 0 : progress.stalledFailures + 1;
	progress.lastBlock = block ?? progress.lastBlock;
	return progress.stalledFailures >= MAX_STALLED_RECEIPT_FAILURES;
}

async function latestBlock(
	publicClient: EscrowPublicClient
): Promise<bigint | undefined> {
	try {
		return await publicClient.getBlockNumber({ cacheTime: WITHOUT_CACHE });
	} catch (error) {
		if (error instanceof BaseError) return undefined;
		throw error;
	}
}

function receiptRetryDelay(attempt: number): number {
	return Math.min(
		RECEIPT_RETRY_INITIAL_MILLISECONDS * RECEIPT_RETRY_FACTOR ** (attempt - 1),
		RECEIPT_RETRY_MAXIMUM_MILLISECONDS
	);
}

async function simulateStep(
	{ walletClient, publicClient }: EscrowClients,
	{ to, data, abi }: EscrowStep
): Promise<void> {
	const { account } = walletClient;
	try {
		await publicClient.call({ account, to, data });
	} catch (error) {
		if (!(error instanceof BaseError)) throw error;
		const { functionName, args } = decodeFunctionData({ abi, data });
		throw getContractError(error, {
			abi,
			address: to,
			functionName,
			args,
			sender: account.address,
		});
	}
}

function sendStep(
	clients: EscrowClients,
	step: EscrowStep
): Promise<TransactionReceipt> {
	const { walletClient, publicClient } = clients;
	const { functionName } = decodeFunctionData(step);
	return confirmTransaction(
		publicClient,
		async () => {
			await simulateStep(clients, step);
			return walletClient.sendTransaction({
				account: walletClient.account,
				chain: walletClient.chain,
				to: step.to,
				data: step.data,
			});
		},
		functionName
	);
}

async function supportsAtomicBatch(
	walletClient: EscrowWalletClient
): Promise<boolean> {
	try {
		const capabilities = await walletClient.getCapabilities({
			account: walletClient.account,
			chainId: walletClient.chain.id,
		});
		const status = capabilities.atomic?.status;
		return status !== undefined && ATOMIC_BATCH_STATUSES.has(status);
	} catch (error) {
		if (error instanceof BaseError) return false;
		throw error;
	}
}

async function sendSteps(
	clients: EscrowClients,
	steps: readonly EscrowStep[]
): Promise<TransactionReceipt[]> {
	const { walletClient, publicClient } = clients;
	if (steps.length > 1 && (await supportsAtomicBatch(walletClient))) {
		const { id } = await readChain(() =>
			walletClient.sendCalls({
				account: walletClient.account,
				calls: steps.map(({ to, data }) => ({ to, data })),
				forceAtomic: true,
			})
		);
		const { receipts = [] } = await readChain(() =>
			waitWhileChainAdvances(
				publicClient,
				() => waitForCallBundle(walletClient, id),
				(cause) => unconfirmedBundle(id, cause)
			)
		);
		const hashes = new Set(receipts.map((receipt) => receipt.transactionHash));
		return Promise.all(
			[...hashes].map((hash) =>
				confirmTransaction(publicClient, async () => hash)
			)
		);
	}
	const sent: TransactionReceipt[] = [];
	for (const step of steps) {
		sent.push(await sendStep(clients, step));
	}
	return sent;
}

export function walletExecutor(clients: EscrowClients): EscrowExecutor {
	return {
		account: clients.walletClient.account.address,
		chainId: clients.walletClient.chain.id,
		execute: (steps) => sendSteps(clients, steps),
	};
}

export function executorFor(
	options: EscrowClients | EscrowExecutorClients
): EscrowExecutor {
	const executor =
		'executor' in options ? options.executor : walletExecutor(options);
	if (executor.chainId !== options.publicClient.chain.id) {
		throw new SnapflowValidationError(
			`The wallet is on chain ${executor.chainId} but the public client on ${options.publicClient.chain.id}`
		);
	}
	return executor;
}

export function lastReceipt(
	receipts: readonly TransactionReceipt[]
): TransactionReceipt {
	const receipt = receipts.at(-1);
	if (!receipt) {
		throw new SnapflowEscrowError('The execution sent no transaction', {});
	}
	return receipt;
}
