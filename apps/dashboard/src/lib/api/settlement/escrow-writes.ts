/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { UpdateAutoTopUp } from '@snapflow/api-client';
import { client } from '@snapflow/api-client/client.gen';
import {
	getAutoTopUpQueryKey,
	getBillingOverviewQueryKey,
} from '@snapflow/api-client/svelte-query';
import {
	type AutoTopUpSetup,
	type Escrow,
	type EscrowExecutorClients,
	type EscrowPublicClient,
	EscrowTransactionOutcome,
	type PasskeySigner,
	SettlementService,
	type SignerLimitRaise,
	type SignerScope,
	SnapflowEscrowError,
	type WalletFeeConfirmation,
	WalletService,
} from '@snapflow/sdk';
import { mutationOptions } from '@tanstack/svelte-query';
import type {
	Address,
	ContractFunctionName,
	erc20Abi,
	Hash,
	TransactionReceipt,
} from 'viem';
import {
	ESCROW_DEPOSIT_MUTATION_KEY,
	ESCROW_WITHDRAWAL_CANCEL_MUTATION_KEY,
	ESCROW_WITHDRAWAL_COMPLETE_MUTATION_KEY,
	ESCROW_WITHDRAWAL_REQUEST_MUTATION_KEY,
	escrowQueryKeys,
} from '#lib/api/settlement/escrow.ts';
import { USDC_BALANCE_QUERY_KEY } from '#lib/integrations/wallet/usdc-balance.ts';
import {
	walletFailure,
	walletMutationFn,
} from '#lib/integrations/wallet/wallet-error.ts';

export type EscrowFunder = EscrowExecutorClients;

export type EscrowFunderSource = () => Promise<EscrowFunder>;

interface EscrowFunderOnly {
	funder: EscrowFunderSource;
}

export interface EscrowAmount extends EscrowFunderOnly {
	amount: bigint;
}

export interface EscrowDepositFor extends EscrowAmount {
	customer: Address;
}

export const FundingDepositStep = {
	Deposit: 'deposit',
	AutomaticPayments: 'automatic-payments',
	Batched: 'batched',
} as const;

export type FundingDepositStep =
	(typeof FundingDepositStep)[keyof typeof FundingDepositStep];

export interface SignerAuthorizationChange extends EscrowFunderOnly {
	scope: SignerScope;
}

export interface EscrowSubmission {
	transactionHash: Hash | null;
	receipt: TransactionReceipt | null;
}

export interface FundingDeposit extends EscrowDepositFor {
	batchedSignerScope: SignerScope | null;
	onStep: (step: FundingDepositStep) => void;
	onDeposited: () => void;
}

interface AutoTopUpChange extends EscrowFunderOnly {
	setup: AutoTopUpSetup;
}

interface SignerChange extends EscrowFunderOnly {
	signer: Address;
}

interface SignerLimitRaiseChange extends SignerChange {
	raise: SignerLimitRaise;
}

interface SignerLimitLowerChange extends SignerChange {
	hourlyCap: SignerLimitRaise['hourlyCap'];
}

export interface PayoutChangeCancellation extends EscrowFunderOnly {
	hosts: readonly Address[];
}

const INDEXING_NOTE = 'It shows here once Snapflow indexes the block.';
const UNCONFIRMED_SENT_MESSAGE = `Sent. ${INDEXING_NOTE}`;

const ALLOWANCE_APPROVAL: ContractFunctionName<typeof erc20Abi, 'nonpayable'> =
	'approve';

const settlement = new SettlementService(client);
const wallets = new WalletService(client);

async function escrowOf(funder: EscrowFunderSource): Promise<Escrow> {
	return settlement.escrow(await funder());
}

export async function safeEscrowFunder(
	signer: PasskeySigner,
	publicClient: EscrowPublicClient,
	confirmFee: WalletFeeConfirmation
): Promise<EscrowFunder> {
	return {
		executor: await wallets.escrowExecutor(signer, publicClient, {
			confirmFee,
		}),
		publicClient,
	};
}

function isUnconfirmedWrite(error: unknown): error is SnapflowEscrowError {
	return (
		error instanceof SnapflowEscrowError &&
		error.transactionOutcome === EscrowTransactionOutcome.Unconfirmed &&
		error.functionName !== ALLOWANCE_APPROVAL
	);
}

async function sentUnlessUnconfirmed(
	send: () => Promise<EscrowSubmission>
): Promise<EscrowSubmission> {
	try {
		return await send();
	} catch (error) {
		if (!isUnconfirmedWrite(error)) throw error;
		return { transactionHash: error.transactionHash ?? null, receipt: null };
	}
}

function sentReceipt(
	send: () => Promise<TransactionReceipt>
): Promise<EscrowSubmission> {
	return sentUnlessUnconfirmed(async () => {
		const receipt = await send();
		return { transactionHash: receipt.transactionHash, receipt };
	});
}

function escrowWrite<TVariables>(
	send: (variables: TVariables) => Promise<TransactionReceipt>
): (variables: TVariables) => Promise<EscrowSubmission> {
	return walletMutationFn((variables: TVariables) =>
		sentReceipt(() => send(variables))
	);
}

function isUnconfirmedSubmission(submission: unknown): boolean {
	return (
		typeof submission === 'object' &&
		submission !== null &&
		'receipt' in submission &&
		submission.receipt === null
	);
}

function confirmedOrSent(
	confirmed?: string
): (submission: unknown) => string | undefined {
	return (submission) =>
		isUnconfirmedSubmission(submission) ? UNCONFIRMED_SENT_MESSAGE : confirmed;
}

async function batchedDeposit(
	funder: EscrowFunderSource,
	amount: bigint,
	signerScope: SignerScope
): Promise<EscrowSubmission> {
	const clients = await funder();
	const hashes = await settlement.setUpDelegatedPayments(
		await settlement.escrow(clients),
		{ deposit: amount, signerScope }
	);
	const hash = hashes.at(-1);
	if (!hash) throw new Error('The deposit sent no transaction');
	const receipt = await clients.publicClient
		.getTransactionReceipt({ hash })
		.catch(() => null);
	return { transactionHash: hash, receipt };
}

async function fundingDeposit({
	funder,
	customer,
	amount,
	batchedSignerScope,
	onStep,
	onDeposited,
}: FundingDeposit): Promise<EscrowSubmission> {
	if (!batchedSignerScope) {
		onStep(FundingDepositStep.Deposit);
		const submission = await sentReceipt(async () =>
			(await escrowOf(funder)).depositFor(customer, amount)
		);
		onDeposited();
		return submission;
	}
	onStep(FundingDepositStep.Batched);
	return sentUnlessUnconfirmed(() =>
		batchedDeposit(funder, amount, batchedSignerScope)
	);
}

export function escrowDepositMutationOptions() {
	return mutationOptions({
		mutationKey: ESCROW_DEPOSIT_MUTATION_KEY,
		mutationFn: walletMutationFn(fundingDeposit),
		meta: {
			failure: walletFailure('The deposit failed'),
			invalidates: [...escrowQueryKeys(), USDC_BALANCE_QUERY_KEY],
		},
	});
}

export function requestWithdrawalMutationOptions() {
	return mutationOptions({
		mutationKey: ESCROW_WITHDRAWAL_REQUEST_MUTATION_KEY,
		mutationFn: escrowWrite(async ({ funder, amount }: EscrowAmount) =>
			(await escrowOf(funder)).requestWithdrawal(amount)
		),
		meta: {
			success: confirmedOrSent(),
			failure: walletFailure('The withdrawal could not be requested'),
			invalidates: escrowQueryKeys(),
		},
	});
}

export function cancelWithdrawalMutationOptions() {
	return mutationOptions({
		mutationKey: ESCROW_WITHDRAWAL_CANCEL_MUTATION_KEY,
		mutationFn: escrowWrite(async ({ funder }: EscrowFunderOnly) =>
			(await escrowOf(funder)).cancelWithdrawal()
		),
		meta: {
			success: confirmedOrSent(),
			failure: walletFailure('The withdrawal could not be cancelled'),
			invalidates: escrowQueryKeys(),
		},
	});
}

export function completeWithdrawalMutationOptions() {
	return mutationOptions({
		mutationKey: ESCROW_WITHDRAWAL_COMPLETE_MUTATION_KEY,
		mutationFn: escrowWrite(async ({ funder }: EscrowFunderOnly) =>
			(await escrowOf(funder)).completeWithdrawal()
		),
		meta: {
			success: confirmedOrSent('Withdrawal sent to your funding wallet'),
			failure: walletFailure('The withdrawal could not be completed'),
			invalidates: [...escrowQueryKeys(), USDC_BALANCE_QUERY_KEY],
		},
	});
}

export function setAutoTopUpMutationOptions() {
	return mutationOptions({
		mutationFn: escrowWrite(async ({ funder, setup }: AutoTopUpChange) =>
			(await escrowOf(funder)).enableAutoTopUp(setup)
		),
		meta: {
			success: confirmedOrSent(
				'Auto top-up sent. It turns on once the transaction confirms.'
			),
			failure: walletFailure('Auto top-up could not be saved'),
			invalidates: [...escrowQueryKeys(), USDC_BALANCE_QUERY_KEY],
		},
	});
}

export function disableAutoTopUpMutationOptions() {
	return mutationOptions({
		mutationFn: escrowWrite(async ({ funder }: EscrowFunderOnly) =>
			(await escrowOf(funder)).disableAutoTopUp()
		),
		meta: {
			success: confirmedOrSent(
				'Auto top-up turns off once the transaction confirms'
			),
			failure: walletFailure('Auto top-up could not be turned off'),
			invalidates: escrowQueryKeys(),
		},
	});
}

export function pauseAutoTopUpMutationOptions() {
	return mutationOptions({
		mutationFn: (paused: UpdateAutoTopUp['paused']) =>
			settlement.updateAutoTopUp({ paused }),
		meta: {
			failure: 'Auto top-up could not be changed',
			invalidates: [getAutoTopUpQueryKey(), getBillingOverviewQueryKey()],
		},
	});
}

export function delegatedSignerMutationOptions() {
	return mutationOptions({
		mutationFn: escrowWrite(
			async ({ funder, scope }: SignerAuthorizationChange) =>
				settlement.authorizeDelegatedSigner(await escrowOf(funder), scope)
		),
		meta: {
			success: confirmedOrSent(`Automatic payments are on. ${INDEXING_NOTE}`),
			failure: walletFailure('Automatic payments could not be turned on'),
			invalidates: escrowQueryKeys(),
		},
	});
}

export function raiseSignerLimitMutationOptions() {
	return mutationOptions({
		mutationFn: escrowWrite(
			async ({ funder, signer, raise }: SignerLimitRaiseChange) =>
				(await escrowOf(funder)).raiseSignerLimit(signer, raise)
		),
		meta: {
			success: confirmedOrSent(`Spending limits raised. ${INDEXING_NOTE}`),
			failure: walletFailure('The spending limits could not be raised'),
			invalidates: escrowQueryKeys(),
		},
	});
}

export function lowerSignerLimitMutationOptions() {
	return mutationOptions({
		mutationFn: escrowWrite(
			async ({ funder, signer, hourlyCap }: SignerLimitLowerChange) =>
				(await escrowOf(funder)).lowerSignerLimit(signer, hourlyCap)
		),
		meta: {
			success: confirmedOrSent(
				`Lower hourly spending limit scheduled. ${INDEXING_NOTE}`
			),
			failure: walletFailure('The hourly spending limit could not be lowered'),
			invalidates: escrowQueryKeys(),
		},
	});
}

export function thawSignerMutationOptions() {
	return mutationOptions({
		mutationFn: escrowWrite(async ({ funder, signer }: SignerChange) =>
			(await escrowOf(funder)).thawSigner(signer)
		),
		meta: {
			success: confirmedOrSent(
				`Automatic payments are stopping. ${INDEXING_NOTE}`
			),
			failure: walletFailure('Automatic payments could not be stopped'),
			invalidates: escrowQueryKeys(),
		},
	});
}

export function revokeSignerMutationOptions() {
	return mutationOptions({
		mutationFn: escrowWrite(async ({ funder, signer }: SignerChange) =>
			(await escrowOf(funder)).revokeSigner(signer)
		),
		meta: {
			success: confirmedOrSent(
				`Automatic payments key revoked. ${INDEXING_NOTE}`
			),
			failure: walletFailure('The automatic payments key could not be revoked'),
			invalidates: escrowQueryKeys(),
		},
	});
}

export function cancelPayoutChangesMutationOptions() {
	return mutationOptions({
		mutationFn: escrowWrite(
			async ({ funder, hosts }: PayoutChangeCancellation) =>
				(await escrowOf(funder)).cancelPayoutChanges(hosts)
		),
		meta: {
			success: confirmedOrSent(`Payout change cancelled. ${INDEXING_NOTE}`),
			failure: walletFailure('The payout change could not be cancelled'),
			invalidates: escrowQueryKeys(),
		},
	});
}
