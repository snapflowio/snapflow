/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import { SECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import {
	type Hash,
	type Hex,
	isAddressEqual,
	keccak256,
	type PublicClient,
	parseEventLogs,
	TransactionNotFoundError,
	type TransactionReceipt,
	TransactionReceiptNotFoundError,
} from 'viem';
import { RELAYER_NONCE_LOCK_NAMESPACE } from '../../../../common/constants/advisory-lock.constants';
import { scopedAbortSignal } from '../../../../common/utils/concurrency/abort-scope.util';
import { isChainUnreachable } from '../../../../common/utils/error/chain-unreachable.util';
import { errorMessage } from '../../../../common/utils/error/error.util';
import { minBigInt } from '../../../../common/utils/fixed-point.util';
import { addSeconds } from '../../../../common/utils/time.util';
import { TypedConfigService } from '../../../../config/services/typed-config.service';
import { lockAdvisoryKey } from '../../../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../../../infra/database/utils/database-time.util';
import { SettingsService } from '../../../../settings/services/settings.service';
import { SAFE_BLOCK_TAG } from '../../../constants/escrow.constants';
import {
	RELAYER_PREPARED_PARAMETERS,
	RELAYER_REVERT_LIMIT,
	RELAYER_SIMULATION_BLOCK_TAG,
	SETTLEMENT_PUBLIC_CLIENT,
	SETTLEMENT_RELAYER_WALLET,
} from '../../../constants/settlement.constants';
import { ClaimAttempt } from '../../../entities/claim-attempt.entity';
import { HostSettlement } from '../../../entities/host-settlement.entity';
import { SettlementTransaction } from '../../../entities/settlement-transaction.entity';
import { HostSettlementStatus } from '../../../enums/host-settlement-status.enum';
import { SettlementTransactionKind } from '../../../enums/settlement-transaction-kind.enum';
import { SettlementTransactionStatus } from '../../../enums/settlement-transaction-status.enum';
import { RelayRefusedException } from '../../../exceptions/relay-refused.exception';
import type { RelayerWallet } from '../../../providers/relayer-wallet.provider';
import {
	recentHostReverts,
	recentWalletReverts,
} from '../../../queries/relayer-reverts.query';
import { ChainBlockTimeService } from '../../../services/escrow/chain-block-time.service';
import { HostPayoutRegistrationService } from '../../../services/payouts/host-payout-registration.service';
import { HostSettlementOutcomeService } from '../../../services/settlements/host-settlement-outcome.service';
import { WalletTransactionOutcomeService } from '../../../services/wallets/wallet-transaction-outcome.service';
import type {
	MarkSent,
	OperatorCall,
	OperatorTransactionSubject,
} from '../../../types/operator-transaction.types';
import { claimFailureOf } from '../../../utils/escrow/claim-failure.util';
import { configuredEscrow } from '../../../utils/escrow/escrow-identity.util';
import { pointSettlementTransactionAt } from '../../../utils/escrow/settlement-transaction-hash.util';
import { RelayerRepricingService } from './relayer-repricing.service';

type Outcome =
	| { status: typeof SettlementTransactionStatus.PENDING }
	| {
			status:
				| typeof SettlementTransactionStatus.SUCCEEDED
				| typeof SettlementTransactionStatus.REVERTED;
			receipt: TransactionReceipt;
	  }
	| { status: typeof SettlementTransactionStatus.DROPPED };

interface ConfirmedChain {
	block: TransactionReceipt['blockNumber'];
	fastBlock: TransactionReceipt['blockNumber'];
	minedNonces: ReadonlyMap<
		SettlementTransaction['relayerAddress'],
		SettlementTransaction['nonce']
	>;
}

const PENDING_OUTCOME: Outcome = {
	status: SettlementTransactionStatus.PENDING,
};

const CLAIMING_KINDS: ReadonlySet<SettlementTransactionKind> = new Set([
	SettlementTransactionKind.HOST_SETTLEMENT,
	SettlementTransactionKind.CLAIM_BATCH,
]);

const FAST_CONFIRMING_KINDS: ReadonlySet<SettlementTransactionKind> = new Set([
	SettlementTransactionKind.WALLET_TRANSACTION,
	SettlementTransactionKind.AUTO_TOP_UP,
	SettlementTransactionKind.SWEEP,
]);

@Injectable()
export class OperatorTransactionService {
	private readonly logger = new Logger(OperatorTransactionService.name);

	constructor(
		private readonly entityManager: EntityManager,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		@Inject(SETTLEMENT_RELAYER_WALLET) private readonly wallet: RelayerWallet,
		private readonly config: TypedConfigService,
		private readonly settings: SettingsService,
		private readonly walletOutcomes: WalletTransactionOutcomeService,
		private readonly settlementOutcomes: HostSettlementOutcomeService,
		private readonly payoutRegistrations: HostPayoutRegistrationService,
		private readonly repricing: RelayerRepricingService,
		private readonly blockTime: ChainBlockTimeService
	) {}

	async send(
		kind: SettlementTransactionKind,
		call: OperatorCall,
		subject: OperatorTransactionSubject = {},
		markSent?: MarkSent
	): Promise<Hash> {
		const request = await this.wallet.prepareTransactionRequest({
			to: call.to,
			data: call.data,
			gas: call.gas,
			parameters: RELAYER_PREPARED_PARAMETERS,
		});
		const { maxFeePerGas } = request;
		if (maxFeePerGas === undefined) {
			throw new Error(
				'The settlement chain did not price the relayer transaction with EIP-1559 fees'
			);
		}
		await this.assertNotThrottled(subject);
		await this.client.call({
			account: this.wallet.account.address,
			to: call.to,
			data: call.data,
			gas: request.gas,
			blockTag: RELAYER_SIMULATION_BLOCK_TAG,
		});
		const chainPending = await this.client.getTransactionCount({
			address: this.wallet.account.address,
			blockTag: 'pending',
		});
		const { transactionHash, signedTransaction } = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				await lockAdvisoryKey(
					manager,
					this.wallet.account.address,
					RELAYER_NONCE_LOCK_NAMESPACE
				);
				scopedAbortSignal()?.throwIfAborted();
				const nonce = await this.nextNonce(manager, chainPending);
				const signed = await this.wallet.signTransaction({
					...request,
					nonce,
				});
				const hash = keccak256(signed);
				await this.record(manager, {
					kind,
					transactionHash: hash,
					nonce,
					signedTransaction: signed,
					initialMaxFeePerGas: maxFeePerGas.toString(),
					subject,
				});
				const marked: Promise<void> = markSent
					? markSent(manager, hash)
					: Promise.resolve();
				await marked;
				return { transactionHash: hash, signedTransaction: signed };
			});
		await this.broadcast(transactionHash, signedTransaction);
		return transactionHash;
	}

	private async assertNotThrottled(
		subject: OperatorTransactionSubject
	): Promise<void> {
		const manager = this.entityManager.fork();
		const escrow = configuredEscrow(this.config);
		const since = addSeconds(
			await databaseNow(manager),
			-RELAYER_REVERT_LIMIT.WINDOW_SECONDS
		);
		const reverts = Math.max(
			subject.hostAddress
				? await recentHostReverts(manager, escrow, subject.hostAddress, since)
				: 0,
			subject.walletTransactionId
				? await recentWalletReverts(
						manager,
						escrow,
						subject.walletTransactionId,
						since
					)
				: 0
		);
		if (reverts >= RELAYER_REVERT_LIMIT.MAXIMUM_REVERTS) {
			throw new RelayRefusedException(
				`${reverts} relayed transactions for this account reverted on chain in the last ${RELAYER_REVERT_LIMIT.WINDOW_SECONDS / SECONDS_PER_HOUR} hours; relaying resumes once they age out`
			);
		}
	}

	private async nextNonce(
		manager: EntityManager,
		chainPending: number
	): Promise<number> {
		const latestRecorded = await manager.findOne(
			SettlementTransaction,
			{
				chainId: this.config.get('settlement.chainId'),
				relayerAddress: this.wallet.account.address,
				status: { $ne: SettlementTransactionStatus.DROPPED },
			},
			{ fields: ['nonce'], orderBy: { nonce: 'DESC' } }
		);
		if (!latestRecorded) return chainPending;
		return Math.max(chainPending, latestRecorded.nonce + 1);
	}

	async claimingChannels(
		manager: EntityManager,
		exceptHostSettlementId?: string
	): Promise<Set<string>> {
		const escrow = configuredEscrow(this.config);
		const pending = await manager.find(
			SettlementTransaction,
			{
				...escrow,
				kind: { $in: [...CLAIMING_KINDS] },
				status: SettlementTransactionStatus.PENDING,
			},
			{ fields: ['id'] }
		);
		const claims =
			pending.length === 0
				? []
				: await manager.find(
						ClaimAttempt,
						{ transactionId: { $in: pending.map(({ id }) => id) } },
						{ fields: ['paymentChannelId'] }
					);
		const queued = await manager.find(
			HostSettlement,
			{
				...escrow,
				status: HostSettlementStatus.QUEUED,
				...(exceptHostSettlementId && {
					id: { $ne: exceptHostSettlementId },
				}),
			},
			{ fields: ['items'] }
		);
		return new Set([
			...claims.map(({ paymentChannelId }) => paymentChannelId),
			...queued.flatMap(({ items }) =>
				items.map(({ paymentChannelId }) => paymentChannelId)
			),
		]);
	}

	async settlePending(): Promise<void> {
		const pending = await this.entityManager.fork().find(
			SettlementTransaction,
			{
				...configuredEscrow(this.config),
				status: SettlementTransactionStatus.PENDING,
			},
			{ orderBy: { nonce: 'ASC', sentAt: 'ASC' } }
		);
		if (pending.length === 0) return;
		const confirmed = await this.confirmedChain(
			new Set(pending.map(({ relayerAddress }) => relayerAddress))
		);
		for (const transaction of pending) {
			try {
				await this.settleOne(transaction, confirmed);
			} catch (error) {
				if (isChainUnreachable(error)) throw error;
				this.logger.error(
					`Concluding relayer transaction ${transaction.transactionHash} failed; retrying on the next run`,
					error
				);
			}
		}
	}

	private async settleOne(
		transaction: SettlementTransaction,
		confirmed: ConfirmedChain
	): Promise<void> {
		const outcome = await this.outcome(transaction, confirmed);
		if (outcome.status === SettlementTransactionStatus.PENDING) return;
		const walletState =
			transaction.walletTransactionId === null
				? null
				: await this.walletOutcomes.walletState(
						transaction.walletTransactionId
					);
		await this.entityManager.fork().transactional(async (manager) => {
			const current = await manager.findOneOrFail(
				SettlementTransaction,
				{ id: transaction.id },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (
				current.status !== SettlementTransactionStatus.PENDING ||
				current.transactionHash !== transaction.transactionHash
			) {
				return;
			}
			current.status = outcome.status;
			current.settledAt = await databaseNow(manager);
			if (
				'receipt' in outcome &&
				outcome.receipt.transactionHash !== current.transactionHash
			) {
				await pointSettlementTransactionAt(
					manager,
					current,
					outcome.receipt.transactionHash
				);
			}
			if (outcome.status === SettlementTransactionStatus.SUCCEEDED) {
				await this.claimsSettled(manager, current, outcome.receipt);
			} else {
				current.error = outcome.status;
				this.logger.warn(
					`Relayer ${current.kind} transaction ${current.transactionHash} ${current.status}`
				);
			}
			await this.walletOutcomes.settle(manager, current, walletState);
			await this.settlementOutcomes.settle(manager, current);
			await this.payoutRegistrations.settle(manager, current);
		});
	}

	private async record(
		manager: EntityManager,
		fields: Pick<
			SettlementTransaction,
			| 'kind'
			| 'transactionHash'
			| 'nonce'
			| 'signedTransaction'
			| 'initialMaxFeePerGas'
		> & { subject: OperatorTransactionSubject }
	): Promise<void> {
		const { subject, ...sent } = fields;
		const now = await databaseNow(manager);
		const transaction = manager.create(SettlementTransaction, {
			...configuredEscrow(this.config),
			...sent,
			relayerAddress: this.wallet.account.address,
			status: SettlementTransactionStatus.PENDING,
			hostAddress: subject.hostAddress ?? null,
			walletTransactionId: subject.walletTransactionId ?? null,
			hostSettlementId: subject.hostSettlementId ?? null,
			error: null,
			sentAt: now,
			signedAt: now,
			settledAt: null,
		});
		await manager.flush();
		(subject.claims ?? []).forEach((claim, itemIndex) => {
			manager.create(ClaimAttempt, {
				...claim,
				transactionId: transaction.id,
				itemIndex,
				paidMicroUsd: null,
				failure: null,
			});
		});
		await manager.flush();
	}

	private async broadcast(
		hash: Hash,
		signedTransaction: Hex
	): Promise<boolean> {
		try {
			await this.wallet.sendRawTransaction({
				serializedTransaction: signedTransaction,
			});
			return true;
		} catch (error) {
			this.logger.warn(
				`Broadcasting relayer transaction ${hash} failed; sending it again or repricing it on the next run: ${errorMessage(error)}`
			);
			return false;
		}
	}

	private async confirmedChain(
		relayers: ReadonlySet<SettlementTransaction['relayerAddress']>
	): Promise<ConfirmedChain> {
		const { settlementConfirmationSeconds } = await this.settings.get();
		const [head, safe, settlementBlocks] = await Promise.all([
			this.client.getBlockNumber({ cacheTime: 0 }),
			this.client.getBlock({ blockTag: SAFE_BLOCK_TAG }),
			this.blockTime.blocksFor(settlementConfirmationSeconds),
		]);
		const fastBlock = head - settlementBlocks;
		const block = minBigInt(fastBlock, safe.number);
		const minedNonces = new Map(
			await Promise.all(
				[...relayers].map(
					async (address) =>
						[
							address,
							await this.client.getTransactionCount({
								address,
								blockNumber: block,
							}),
						] as const
				)
			)
		);
		return { block, fastBlock, minedNonces };
	}

	private async outcome(
		transaction: SettlementTransaction,
		confirmed: ConfirmedChain
	): Promise<Outcome> {
		const receipt = await this.minedReceipt(transaction);
		if (receipt) {
			const confirmedBlock = FAST_CONFIRMING_KINDS.has(transaction.kind)
				? confirmed.fastBlock
				: confirmed.block;
			if (receipt.blockNumber > confirmedBlock) return PENDING_OUTCOME;
			return receipt.status === 'success'
				? { status: SettlementTransactionStatus.SUCCEEDED, receipt }
				: { status: SettlementTransactionStatus.REVERTED, receipt };
		}
		const minedNonce = confirmed.minedNonces.get(transaction.relayerAddress);
		if (minedNonce !== undefined && minedNonce > transaction.nonce) {
			return { status: SettlementTransactionStatus.DROPPED };
		}
		if (
			!(await this.known(transaction.transactionHash)) &&
			(await this.broadcast(
				transaction.transactionHash,
				transaction.signedTransaction
			))
		) {
			return PENDING_OUTCOME;
		}
		const repriced = await this.repricing.repriceWhenStuck(transaction);
		if (repriced) {
			await this.broadcast(
				repriced.transactionHash,
				repriced.signedTransaction
			);
		}
		return PENDING_OUTCOME;
	}

	private async minedReceipt(
		transaction: SettlementTransaction
	): Promise<TransactionReceipt | null> {
		for (const hash of [
			transaction.transactionHash,
			...transaction.replacedTransactionHashes,
		]) {
			const receipt = await this.receipt(hash);
			if (receipt) return receipt;
		}
		return null;
	}

	private async receipt(hash: Hash): Promise<TransactionReceipt | null> {
		try {
			return await this.client.getTransactionReceipt({ hash });
		} catch (error) {
			if (error instanceof TransactionReceiptNotFoundError) return null;
			throw error;
		}
	}

	private async known(hash: Hash): Promise<boolean> {
		try {
			await this.client.getTransaction({ hash });
			return true;
		} catch (error) {
			if (error instanceof TransactionNotFoundError) return false;
			throw error;
		}
	}

	private async claimsSettled(
		manager: EntityManager,
		transaction: SettlementTransaction,
		receipt: TransactionReceipt
	): Promise<void> {
		if (!CLAIMING_KINDS.has(transaction.kind)) return;
		const attempts = await manager.find(
			ClaimAttempt,
			{ transactionId: transaction.id },
			{ orderBy: { itemIndex: 'ASC' } }
		);
		if (attempts.length === 0) return;
		const results = parseEventLogs({
			abi: snapflowEscrowAbi,
			eventName: 'ClaimResult',
			logs: receipt.logs.filter(({ address }) =>
				isAddressEqual(address, transaction.contractAddress)
			),
		});
		attempts.forEach((attempt, index) => {
			const result = results[index];
			if (!result) {
				throw new Error(
					`Claim batch ${transaction.transactionHash} reported ${results.length} results for ${attempts.length} items`
				);
			}
			attempt.paidMicroUsd = result.args.paid.toString();
			attempt.failure = claimFailureOf(result.args.reason);
		});
	}
}
