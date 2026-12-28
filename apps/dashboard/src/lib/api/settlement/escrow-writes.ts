/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { turnOffAutoTopUp, type UpdateAutoTopUp } from '@snapflow/api-client';
import {
	getBillingOverviewQueryKey,
	listAutoTopUpsQueryKey,
} from '@snapflow/api-client/svelte-query';
import {
	type AutoSweepSetup,
	type AutoTopUpSetup,
	type Escrow,
	type EscrowExecutorClients,
	type EscrowExecutorOptions,
	type EscrowPublicClient,
	EscrowTransactionOutcome,
	type PasskeySigner,
	SettlementService,
	type SignerLimitRaise,
	type SignerScope,
	SnapflowEscrowError,
	WalletService,
} from '@snapflow/sdk';
import { mutationOptions } from '@tanstack/svelte-query';
import {
	type Address,
	type ContractFunctionName,
	type erc20Abi,
	getAddress,
	type Hash,
	isAddressEqual,
	type TransactionReceipt,
} from 'viem';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import {
	ESCROW_DEPOSIT_MUTATION_KEY,
	ESCROW_WITHDRAWAL_CANCEL_MUTATION_KEY,
	ESCROW_WITHDRAWAL_REQUEST_MUTATION_KEY,
	escrowQueryKeys,
} from '#lib/api/settlement/escrow.ts';
import { sdkContext } from '#lib/api/settlement/sdk-context.ts';
import { USDC_BALANCE_QUERY_KEY } from '#lib/integrations/wallet/usdc-balance.ts';
import {
	walletFailure,
	walletMutationFn,
} from '#lib/integrations/wallet/wallet-error.ts';

export type EscrowFunder = EscrowExecutorClients;

export type EscrowFunderSource = () => Promise<EscrowFunder>;

export type SafeRelayOptions = Required<
	Pick<EscrowExecutorOptions, 'confirmFee' | 'onSubmitted'>
>;

interface EscrowFunderOnly {
	funder: EscrowFunderSource;
}

export interface EscrowAmount extends EscrowFunderOnly {
	amount: bigint;
}

export interface EscrowDepositFor extends EscrowAmount {
	customer: Address;
}

export interface SignerAuthorizationChange extends EscrowFunderOnly {
	scope: SignerScope;
	autoSweep: AutoSweepSetup | null;
}

export interface EscrowSubmission {
	transactionHash: Hash | null;
	receipt: TransactionReceipt | null;
}

interface AutoTopUpChange extends EscrowFunderOnly {
	setup: AutoTopUpSetup;
	threshold: UpdateAutoTopUp['threshold'];
	consent: UpdateAutoTopUp['consent'];
}

interface AutoTopUpRemoval extends EscrowFunderOnly {
	customer: Address;
}

interface AutoTopUpSettings extends UpdateAutoTopUp {
	payer: Address;
}

interface AutoSweepChange extends EscrowFunderOnly {
	setup: AutoSweepSetup;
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

const TERMS_INDEXING_CHECKS = 30;
const TERMS_INDEXING_INTERVAL_MILLISECONDS = 1_000;
const INDEXING_NOTE = 'It shows here once Snapflow indexes the block.';
const UNCONFIRMED_SENT_MESSAGE = `Sent. ${INDEXING_NOTE}`;

const ALLOWANCE_APPROVAL: ContractFunctionName<typeof erc20Abi, 'nonpayable'> =
	'approve';

const settlement = new SettlementService(sdkContext);
const wallets = new WalletService(sdkContext);

async function escrowOf(funder: EscrowFunderSource): Promise<Escrow> {
	return settlement.escrow(await funder());
}

export async function safeEscrowFunder(
	signer: PasskeySigner,
	publicClient: EscrowPublicClient,
	options: SafeRelayOptions
): Promise<EscrowFunder> {
	return {
		executor: await wallets.escrowExecutor(signer, publicClient, options),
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

export function sentReceipt(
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

export function confirmedOrSent(
	confirmed?: string
): (submission: unknown) => string | undefined {
	return (submission) =>
		isUnconfirmedSubmission(submission) ? UNCONFIRMED_SENT_MESSAGE : confirmed;
}

async function authorizeAutomaticPayments({
	funder,
	scope,
	autoSweep,
}: SignerAuthorizationChange): Promise<EscrowSubmission> {
	const clients = await funder();
	const escrow = await settlement.escrow(clients);
	const hashes = await escrow.depositAndAuthorize({
		signers: [await settlement.delegatedSignerAuthorization(escrow, scope)],
		autoSweep: autoSweep ?? undefined,
	});
	const hash = hashes.at(-1);
	if (!hash) throw new Error('Automatic payments sent no transaction');
	const receipt = await clients.publicClient
		.getTransactionReceipt({ hash })
		.catch(() => null);
	return { transactionHash: hash, receipt };
}

export function escrowDepositMutationOptions() {
	return mutationOptions({
		mutationKey: ESCROW_DEPOSIT_MUTATION_KEY,
		mutationFn: escrowWrite(
			async ({ funder, customer, amount }: EscrowDepositFor) =>
				(await escrowOf(funder)).depositFor(customer, amount)
		),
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

export class AutoTopUpNotTurnedOnError extends SnapflowError {
	public override readonly name = 'AutoTopUpNotTurnedOnError';
	public readonly settings: AutoTopUpSettings;

	public constructor(settings: AutoTopUpSettings, cause: unknown) {
		super(
			'The terms are saved on chain, but auto top-up is not turned on yet. Trying again needs no wallet request.',
			{ cause }
		);
		this.settings = settings;
	}
}

async function updateAutoTopUp({
	payer,
	...settings
}: AutoTopUpSettings): Promise<void> {
	await settlement.autoTopUp(payer).update(settings);
}

async function termsIndexed(
	payer: Address,
	{ limits }: AutoTopUpSetup
): Promise<void> {
	for (let check = 0; check < TERMS_INDEXING_CHECKS; check++) {
		const { items } = await settlement.autoTopUps();
		const terms = items.find((item) =>
			isAddressEqual(getAddress(item.payerAddress), payer)
		)?.terms;
		if (
			terms?.amount === limits.amount.toString() &&
			terms.timesPerDay === limits.timesPerDay
		) {
			return;
		}
		await new Promise((resolve) =>
			setTimeout(resolve, TERMS_INDEXING_INTERVAL_MILLISECONDS)
		);
	}
}

async function turnOnAutoTopUp(
	settings: AutoTopUpSettings,
	setup: AutoTopUpSetup
): Promise<void> {
	try {
		await termsIndexed(settings.payer, setup);
		await updateAutoTopUp(settings);
	} catch (error) {
		throw new AutoTopUpNotTurnedOnError(settings, error);
	}
}

export function setAutoTopUpMutationOptions() {
	return mutationOptions({
		mutationFn: walletMutationFn(
			async ({ funder, setup, threshold, consent }: AutoTopUpChange) => {
				const escrow = await escrowOf(funder);
				const submission = await sentReceipt(() =>
					escrow.enableAutoTopUp(setup)
				);
				await turnOnAutoTopUp(
					{ payer: escrow.account, paused: false, threshold, consent },
					setup
				);
				return submission;
			}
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
		mutationFn: escrowWrite(async ({ funder, customer }: AutoTopUpRemoval) =>
			(await escrowOf(funder)).disableAutoTopUp(customer)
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

export function turnOffAutoTopUpLinkMutationOptions() {
	return mutationOptions({
		mutationFn: async (token: string) =>
			(await turnOffAutoTopUp({ body: { token } })).data,
	});
}

export function updateAutoTopUpMutationOptions() {
	return mutationOptions({
		mutationFn: updateAutoTopUp,
		meta: {
			failure: 'Auto top-up could not be changed',
			invalidates: [listAutoTopUpsQueryKey(), getBillingOverviewQueryKey()],
		},
	});
}

export function enableAutoSweepMutationOptions() {
	return mutationOptions({
		mutationFn: escrowWrite(async ({ funder, setup }: AutoSweepChange) =>
			(await escrowOf(funder)).enableAutoSweep(setup)
		),
		meta: {
			success: confirmedOrSent(
				'USDC sent to the team wallet now moves to your balance'
			),
			failure: walletFailure('Moving wallet USDC could not be turned on'),
			invalidates: escrowQueryKeys(),
		},
	});
}

export function disableAutoSweepMutationOptions() {
	return mutationOptions({
		mutationFn: escrowWrite(async ({ funder }: EscrowFunderOnly) =>
			(await escrowOf(funder)).disableAutoSweep()
		),
		meta: {
			success: confirmedOrSent('USDC sent to the team wallet now stays there'),
			failure: walletFailure('Moving wallet USDC could not be turned off'),
			invalidates: escrowQueryKeys(),
		},
	});
}

export function delegatedSignerMutationOptions() {
	return mutationOptions({
		mutationFn: walletMutationFn((change: SignerAuthorizationChange) =>
			sentUnlessUnconfirmed(() => authorizeAutomaticPayments(change))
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
			success: confirmedOrSent(`Automatic payments updated. ${INDEXING_NOTE}`),
			failure: walletFailure('Automatic payments could not be updated'),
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
