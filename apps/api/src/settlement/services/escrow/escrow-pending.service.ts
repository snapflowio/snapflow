/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import {
	type Address,
	BaseError,
	getAddress,
	type Hash,
	isAddressEqual,
	type PublicClient,
	parseEventLogs,
} from 'viem';
import { errorMessage } from '../../../common/utils/error/error.util';
import { minBigInt } from '../../../common/utils/fixed-point.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import {
	DEPOSITED_EVENT,
	ESCROW_PENDING,
	SAFE_BLOCK_TAG,
} from '../../constants/escrow.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import type { EscrowDepositStatusDto } from '../../dto/escrow/escrow-deposit-status.dto';
import type {
	EscrowPendingChangesDto,
	PendingEscrowDepositDto,
} from '../../dto/escrow/escrow-pending.dto';
import { SettlementChainCursor } from '../../entities/escrow/settlement-chain-cursor.entity';
import { SettlementEvent } from '../../entities/events/settlement-event.entity';
import { EscrowDepositStatus } from '../../enums/escrow/escrow-deposit-status.enum';
import { PendingDepositKind } from '../../enums/escrow/pending-deposit-kind.enum';
import { PendingDepositStage } from '../../enums/escrow/pending-deposit-stage.enum';
import { EscrowPendingUnavailableException } from '../../exceptions/escrow-pending-unavailable.exception';
import {
	routedDepositPayers,
	unprocessedDeposits,
} from '../../queries/escrow/unprocessed-deposits.query';
import { teamWalletAddress } from '../../queries/wallets/team-wallet-owners.query';
import type { EscrowIdentity } from '../../types/escrow.types';
import type {
	CachedPendingChanges,
	ChainPendingChanges,
} from '../../types/escrow-pending.types';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import {
	confirmationsAt,
	newestDepositFirst,
	notFoundDeposit,
	pendingLogKey,
	pendingRange,
} from '../../utils/escrow/escrow-pending.util';
import { normalizedTransactionHash } from '../../utils/escrow/settlement-transaction-hash.util';
import { transactionReceipt } from '../../utils/transaction-receipt.util';
import { ChainPaceService } from '../chain/chain-pace.service';
import { SettlementLogReaderService } from '../events/settlement-log-reader.service';
import { ChainBlockTimeService } from './chain-block-time.service';
import { EscrowPendingChainService } from './escrow-pending-chain.service';

const NO_WALLET = '';

@Injectable()
export class EscrowPendingService {
	private readonly logger = new Logger(EscrowPendingService.name);
	private readonly cache = new Map<string, CachedPendingChanges>();

	constructor(
		private readonly entityManager: EntityManager,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly logs: SettlementLogReaderService,
		private readonly blockTime: ChainBlockTimeService,
		private readonly chain: EscrowPendingChainService,
		private readonly pace: ChainPaceService
	) {}

	async depositStatus(
		organizationId: string,
		hash: Hash
	): Promise<EscrowDepositStatusDto> {
		const manager = this.entityManager.fork();
		const escrow = configuredEscrow(this.config);
		const transactionHash = normalizedTransactionHash(hash);
		const wallet = await teamWalletAddress(manager, escrow, organizationId);
		if (!wallet) return notFoundDeposit(transactionHash);
		const indexed = await manager.find(
			SettlementEvent,
			{
				...escrow,
				kind: DEPOSITED_EVENT,
				transactionHash,
				customerAddress: wallet,
			},
			{ fields: ['args', 'blockNumber', 'processedAt'] }
		);
		if (indexed.length > 0) {
			return {
				transactionHash,
				status: indexed.every(({ processedAt }) => processedAt !== null)
					? EscrowDepositStatus.CREDITED
					: EscrowDepositStatus.FINALIZING,
				amountMicroUsd: indexed
					.reduce((sum, { args }) => sum + BigInt(args.amount), 0n)
					.toString(),
				blockNumber: indexed[0].blockNumber,
			};
		}
		const receipt = await this.fromChain(() =>
			transactionReceipt(this.client, transactionHash)
		);
		if (receipt?.status !== 'success') {
			return notFoundDeposit(transactionHash);
		}
		const deposits = parseEventLogs({
			abi: snapflowEscrowAbi,
			eventName: 'Deposited',
			logs: receipt.logs,
		}).filter(
			(log) =>
				isAddressEqual(log.address, escrow.contractAddress) &&
				isAddressEqual(log.args.customer, wallet)
		);
		if (deposits.length === 0) return notFoundDeposit(transactionHash);
		return {
			transactionHash,
			status: EscrowDepositStatus.CONFIRMING,
			amountMicroUsd: deposits
				.reduce((sum, { args }) => sum + args.amount, 0n)
				.toString(),
			blockNumber: Number(receipt.blockNumber),
		};
	}

	async changes(organizationId: string): Promise<EscrowPendingChangesDto> {
		const manager = this.entityManager.fork();
		const escrow = configuredEscrow(this.config);
		const { confirmationSeconds, largeDepositConfirmationSeconds } =
			this.config.get('settlement');
		const [wallet, cursor, latestBlock, safe] = await Promise.all([
			teamWalletAddress(manager, escrow, organizationId),
			manager.findOne(SettlementChainCursor, escrow),
			this.fromChain(() => this.client.getBlockNumber()),
			this.fromChain(() => this.client.getBlock({ blockTag: SAFE_BLOCK_TAG })),
		]);
		if (wallet) await this.pace.markActive();
		const [settlementBlocks, largeDepositBlocks] = await this.fromChain(() =>
			Promise.all([
				this.blockTime.blocksFor(confirmationSeconds),
				this.blockTime.blocksFor(largeDepositConfirmationSeconds),
			])
		);
		const indexedThroughBlock = cursor?.lastIndexedBlock ?? null;
		const range = wallet
			? pendingRange(wallet, {
					deploymentBlock: BigInt(
						this.config.get('settlement.escrowDeploymentBlock')
					),
					maximumBlocks: this.logs.maximumBlocks,
					indexedThroughBlock,
					settledThroughBlock: minBigInt(
						latestBlock - settlementBlocks,
						safe.number
					),
					latestBlock,
				})
			: null;
		const [chain, { deposits: unprocessed, payers }] = await Promise.all([
			this.cached(
				[
					escrow.contractAddress,
					wallet ?? NO_WALLET,
					range?.fromBlock ?? latestBlock,
					range?.unindexedFromBlock ?? latestBlock,
					latestBlock,
				].join(ESCROW_PENDING.CACHE_KEY_SEPARATOR),
				() =>
					this.fromChain(() =>
						this.chain.read(escrow, range, latestBlock, safe.number)
					)
			),
			wallet
				? this.unprocessed(manager, escrow, organizationId)
				: { deposits: [], payers: new Map<Hash, Address>() },
		]);
		const confirming = chain.deposits.map(
			(deposit): PendingEscrowDepositDto => ({
				...deposit,
				requiredConfirmations: Number(settlementBlocks),
			})
		);
		const finalizing = unprocessed.map(
			(event): PendingEscrowDepositDto => ({
				kind: PendingDepositKind.ESCROW,
				stage: PendingDepositStage.FINALIZING,
				transactionHash: event.transactionHash,
				logIndex: event.logIndex,
				payerAddress:
					payers.get(event.transactionHash) ?? getAddress(event.args.payer),
				amountMicroUsd: event.args.amount,
				blockNumber: event.blockNumber,
				blockTimestamp: event.blockTimestamp.toISOString(),
				confirmations: confirmationsAt(latestBlock, BigInt(event.blockNumber)),
				requiredConfirmations: Number(largeDepositBlocks),
			})
		);
		const finalizingKeys = new Set(finalizing.map(pendingLogKey));
		return {
			latestBlock: Number(latestBlock),
			safeBlock: chain.safeBlock,
			indexedThroughBlock,
			observedAt: new Date().toISOString(),
			deposits: [
				...finalizing,
				...confirming.filter(
					(deposit) => !finalizingKeys.has(pendingLogKey(deposit))
				),
			].sort(newestDepositFirst),
			withdrawalChanges: chain.withdrawalChanges,
			autoTopUpChanges: chain.autoTopUpChanges,
		};
	}

	private async unprocessed(
		manager: EntityManager,
		escrow: EscrowIdentity,
		organizationId: string
	) {
		const deposits = await unprocessedDeposits(manager, escrow, organizationId);
		return {
			deposits,
			payers: await routedDepositPayers(
				manager,
				escrow,
				deposits.map(({ transactionHash }) => transactionHash)
			),
		};
	}

	private cached(
		key: string,
		read: () => Promise<ChainPendingChanges>
	): Promise<ChainPendingChanges> {
		const now = Date.now();
		for (const [cachedKey, entry] of this.cache) {
			if (entry.expiresAt <= now) this.cache.delete(cachedKey);
		}
		const hit = this.cache.get(key);
		if (hit) return hit.changes;
		const changes = read().catch((error: unknown) => {
			this.cache.delete(key);
			throw error;
		});
		this.cache.set(key, {
			expiresAt: now + ESCROW_PENDING.CACHE_MILLISECONDS,
			changes,
		});
		return changes;
	}

	private async fromChain<T>(work: () => Promise<T>): Promise<T> {
		try {
			return await work();
		} catch (error) {
			if (!(error instanceof BaseError)) throw error;
			this.logger.warn(
				`Could not read pending escrow changes from the settlement chain: ${errorMessage(error)}`
			);
			throw new EscrowPendingUnavailableException(error);
		}
	}
}
