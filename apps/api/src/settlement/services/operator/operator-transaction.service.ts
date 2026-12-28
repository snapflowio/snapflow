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
import { SECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import {
	type Hash,
	type Hex,
	keccak256,
	type PublicClient,
	TransactionNotFoundError,
	type TransactionReceipt,
} from 'viem';
import { RELAYER_NONCE_LOCK_NAMESPACE } from '../../../common/constants/advisory-lock.constants';
import { scopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { isChainUnreachable } from '../../../common/utils/error/chain-unreachable.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { minBigInt } from '../../../common/utils/fixed-point.util';
import { addSeconds } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { lockAdvisoryKey } from '../../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SAFE_BLOCK_TAG } from '../../constants/escrow.constants';
import {
	RELAYER_PREPARED_PARAMETERS,
	RELAYER_REVERT_LIMIT,
	RELAYER_SIMULATION_BLOCK_TAG,
	SETTLEMENT_PUBLIC_CLIENT,
} from '../../constants/settlement.constants';
import { SettlementTransaction } from '../../entities/settlement-transaction.entity';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import { SettlementTransactionStatus } from '../../enums/settlement-transaction-status.enum';
import { RelayRefusedException } from '../../exceptions/relay-refused.exception';
import type { RelayerWallet } from '../../providers/relayer-wallet.provider';
import {
	recentHostReverts,
	recentWalletReverts,
} from '../../queries/operator/relayer-reverts.query';
import type {
	MarkSent,
	OperatorCall,
	OperatorTransactionSubject,
} from '../../types/operator-transaction.types';
import { pointSettlementTransactionAt } from '../../utils/escrow/settlement-transaction-hash.util';
import { transactionReceipt } from '../../utils/transaction-receipt.util';
import { ChainPaceService } from '../chain/chain-pace.service';
import { CollectionOutcomeService } from '../collection/collection-outcome.service';
import { EarningsOutcomeService } from '../earnings/earnings-outcome.service';
import { ChainBlockTimeService } from '../escrow/chain-block-time.service';
import { HostPayoutRegistrationService } from '../payouts/host-payout-registration.service';
import { WalletTransactionOutcomeService } from '../wallets/wallet-transaction-outcome.service';
import { OperatorWalletsService } from './operator-wallets.service';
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

const EVENT_IDENTIFIED_KINDS: ReadonlySet<SettlementTransactionKind> = new Set([
	SettlementTransactionKind.EARNINGS_POSTING,
	SettlementTransactionKind.EARNINGS_REDUCTION,
]);

const FAST_CONFIRMING_KINDS: ReadonlySet<SettlementTransactionKind> = new Set([
	SettlementTransactionKind.WALLET_TRANSACTION,
	SettlementTransactionKind.AUTO_TOP_UP,
	SettlementTransactionKind.SWEEP,
]);

function concluded(receipt: TransactionReceipt): Outcome {
	return receipt.status === 'success'
		? { status: SettlementTransactionStatus.SUCCEEDED, receipt }
		: { status: SettlementTransactionStatus.REVERTED, receipt };
}

@Injectable()
export class OperatorTransactionService {
	private readonly logger = new Logger(OperatorTransactionService.name);

	constructor(
		private readonly entityManager: EntityManager,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly wallets: OperatorWalletsService,
		private readonly config: TypedConfigService,
		private readonly walletOutcomes: WalletTransactionOutcomeService,
		private readonly collectionOutcomes: CollectionOutcomeService,
		private readonly earningsOutcomes: EarningsOutcomeService,
		private readonly payoutRegistrations: HostPayoutRegistrationService,
		private readonly repricing: RelayerRepricingService,
		private readonly blockTime: ChainBlockTimeService,
		private readonly pace: ChainPaceService
	) {}

	async send(
		kind: SettlementTransactionKind,
		call: OperatorCall,
		subject: OperatorTransactionSubject = {},
		markSent?: MarkSent
	): Promise<Hash> {
		const wallet = this.wallets.forKind(kind);
		const request = await wallet.prepareTransactionRequest({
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
			account: wallet.account.address,
			to: call.to,
			data: call.data,
			gas: request.gas,
			blockTag: RELAYER_SIMULATION_BLOCK_TAG,
		});
		const chainPending = await this.client.getTransactionCount({
			address: wallet.account.address,
			blockTag: 'pending',
		});
		const { transactionHash, signedTransaction } = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				await lockAdvisoryKey(
					manager,
					wallet.account.address,
					RELAYER_NONCE_LOCK_NAMESPACE
				);
				scopedAbortSignal()?.throwIfAborted();
				const nonce = await this.nextNonce(manager, wallet, chainPending);
				const signed = await wallet.signTransaction({ ...request, nonce });
				const hash = keccak256(signed);
				await this.record(manager, wallet, {
					kind,
					contractAddress: call.to,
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
		await this.broadcast(wallet, transactionHash, signedTransaction);
		return transactionHash;
	}

	private async assertNotThrottled(
		subject: OperatorTransactionSubject
	): Promise<void> {
		const manager = this.entityManager.fork();
		const chainId = this.config.get('settlement.chainId');
		const since = addSeconds(
			await databaseNow(manager),
			-RELAYER_REVERT_LIMIT.WINDOW_SECONDS
		);
		const reverts = Math.max(
			subject.hostAddress
				? await recentHostReverts(manager, chainId, subject.hostAddress, since)
				: 0,
			subject.walletTransactionId
				? await recentWalletReverts(
						manager,
						chainId,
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
		wallet: RelayerWallet,
		chainPending: number
	): Promise<number> {
		const latestRecorded = await manager.findOne(
			SettlementTransaction,
			{
				chainId: this.config.get('settlement.chainId'),
				relayerAddress: wallet.account.address,
				status: { $ne: SettlementTransactionStatus.DROPPED },
			},
			{ fields: ['nonce'], orderBy: { nonce: 'DESC' } }
		);
		if (!latestRecorded) return chainPending;
		return Math.max(chainPending, latestRecorded.nonce + 1);
	}

	async settlePending(): Promise<void> {
		const pending = await this.entityManager.fork().find(
			SettlementTransaction,
			{
				chainId: this.config.get('settlement.chainId'),
				status: SettlementTransactionStatus.PENDING,
			},
			{ orderBy: { nonce: 'ASC', sentAt: 'ASC' } }
		);
		if (pending.length === 0) return;
		await this.pace.markActive();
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

	async reopenOrphaned(settledSince: Date): Promise<number> {
		const concluded = await this.entityManager.fork().find(
			SettlementTransaction,
			{
				chainId: this.config.get('settlement.chainId'),
				kind: { $in: [...FAST_CONFIRMING_KINDS] },
				status: {
					$in: [
						SettlementTransactionStatus.SUCCEEDED,
						SettlementTransactionStatus.REVERTED,
					],
				},
				settledAt: { $gte: settledSince },
			},
			{ orderBy: { nonce: 'ASC' } }
		);
		let reopened = 0;
		for (const transaction of concluded) {
			if (await this.minedReceipt(transaction)) continue;
			await this.entityManager.fork().transactional(async (manager) => {
				const current = await manager.findOneOrFail(
					SettlementTransaction,
					{ id: transaction.id },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				manager.assign(current, {
					status: SettlementTransactionStatus.PENDING,
					settledAt: null,
					error: null,
				});
				await this.walletOutcomes.reopen(manager, current);
			});
			reopened += 1;
		}
		return reopened;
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
		const receipt = 'receipt' in outcome ? outcome.receipt : null;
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
			if (receipt && receipt.transactionHash !== current.transactionHash) {
				await pointSettlementTransactionAt(
					manager,
					current,
					receipt.transactionHash
				);
			}
			if (outcome.status !== SettlementTransactionStatus.SUCCEEDED) {
				current.error = outcome.status;
				this.logger.warn(
					`Relayer ${current.kind} transaction ${current.transactionHash} ${current.status}`
				);
			}
			await this.walletOutcomes.settle(manager, current, walletState);
			await this.collectionOutcomes.settle(manager, current, receipt);
			await this.earningsOutcomes.settle(manager, current, receipt);
			await this.payoutRegistrations.settle(manager, current);
		});
	}

	private async record(
		manager: EntityManager,
		wallet: RelayerWallet,
		fields: Pick<
			SettlementTransaction,
			| 'kind'
			| 'contractAddress'
			| 'transactionHash'
			| 'nonce'
			| 'signedTransaction'
			| 'initialMaxFeePerGas'
		> & { subject: OperatorTransactionSubject }
	): Promise<void> {
		const { subject, ...sent } = fields;
		const now = await databaseNow(manager);
		manager.create(SettlementTransaction, {
			...sent,
			chainId: this.config.get('settlement.chainId'),
			relayerAddress: wallet.account.address,
			status: SettlementTransactionStatus.PENDING,
			hostAddress: subject.hostAddress ?? null,
			walletTransactionId: subject.walletTransactionId ?? null,
			error: null,
			sentAt: now,
			signedAt: now,
			settledAt: null,
		});
		await manager.flush();
	}

	private async broadcast(
		wallet: RelayerWallet,
		hash: Hash,
		signedTransaction: Hex
	): Promise<boolean> {
		try {
			await wallet.sendRawTransaction({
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
		const { confirmationSeconds } = this.config.get('settlement');
		const [head, safe, settlementBlocks] = await Promise.all([
			this.client.getBlockNumber({ cacheTime: 0 }),
			this.client.getBlock({ blockTag: SAFE_BLOCK_TAG }),
			this.blockTime.blocksFor(confirmationSeconds),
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
			return concluded(receipt);
		}
		const minedNonce = confirmed.minedNonces.get(transaction.relayerAddress);
		if (minedNonce !== undefined && minedNonce > transaction.nonce) {
			return EVENT_IDENTIFIED_KINDS.has(transaction.kind)
				? this.outcomeByReference(transaction, confirmed.block)
				: { status: SettlementTransactionStatus.DROPPED };
		}
		const wallet = this.wallets.signerOf(transaction.relayerAddress);
		if (
			wallet &&
			!(await this.known(transaction.transactionHash)) &&
			(await this.broadcast(
				wallet,
				transaction.transactionHash,
				transaction.signedTransaction
			))
		) {
			return PENDING_OUTCOME;
		}
		const repriced = await this.repricing.repriceWhenStuck(transaction);
		if (repriced && wallet) {
			await this.broadcast(
				wallet,
				repriced.transactionHash,
				repriced.signedTransaction
			);
		}
		return PENDING_OUTCOME;
	}

	private async outcomeByReference(
		transaction: SettlementTransaction,
		confirmedBlock: ConfirmedChain['block']
	): Promise<Outcome> {
		const referenced = await this.earningsOutcomes.minedByReference(
			transaction,
			confirmedBlock
		);
		if (!referenced.indexed) return PENDING_OUTCOME;
		if (referenced.transactionHash === null) {
			return { status: SettlementTransactionStatus.DROPPED };
		}
		const receipt = await transactionReceipt(
			this.client,
			referenced.transactionHash
		);
		if (!receipt || receipt.blockNumber > confirmedBlock) {
			return PENDING_OUTCOME;
		}
		this.logger.warn(
			`Relayer ${transaction.kind} transaction ${transaction.transactionHash} with nonce ${transaction.nonce} was mined as ${receipt.transactionHash}, found by its reference in the indexed events; it is concluded from that transaction`
		);
		return concluded(receipt);
	}

	private async minedReceipt(
		transaction: SettlementTransaction
	): Promise<TransactionReceipt | null> {
		for (const hash of [
			transaction.transactionHash,
			...transaction.replacedTransactionHashes,
		]) {
			const receipt = await transactionReceipt(this.client, hash);
			if (receipt) return receipt;
		}
		return null;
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
}
