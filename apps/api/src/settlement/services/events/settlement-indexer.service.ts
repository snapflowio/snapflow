/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Hash, PublicClient } from 'viem';
import { fullJitterBackoffMilliseconds } from '../../../common/utils/concurrency/full-jitter-backoff.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { maxBigInt, minBigInt } from '../../../common/utils/fixed-point.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import {
	FINALIZED_BLOCK_TAG,
	SAFE_BLOCK_TAG,
	SETTLEMENT_INDEXER,
} from '../../constants/escrow.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import { SettlementChainCursor } from '../../entities/escrow/settlement-chain-cursor.entity';
import type { SettlementContractIdentity } from '../../types/escrow.types';
import type { BlockRange } from '../../utils/escrow/block-range.util';
import {
	configuredEscrow,
	settlementContracts,
} from '../../utils/escrow/escrow-identity.util';
import { blockCount } from '../../utils/escrow/log-range-error.util';
import type { SettlementBlockBounds } from '../../utils/events/settlement-event-posting.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';
import { ChainPaceService } from '../chain/chain-pace.service';
import { ChainBlockTimeService } from '../escrow/chain-block-time.service';
import {
	type SettlementContractPage,
	SettlementIngestionService,
} from './settlement-ingestion.service';
import { SettlementLogReaderService } from './settlement-log-reader.service';
import { SettlementReorganizationService } from './settlement-reorganization.service';

interface ContractCursor {
	contract: SettlementContractIdentity;
	nextBlock: bigint;
}

function firstUnreadBlock(
	cursors: readonly ContractCursor[],
	confirmedHead: bigint
): bigint {
	return minBigInt(
		confirmedHead + 1n,
		...cursors.map(({ nextBlock }) => nextBlock)
	);
}

@Injectable()
export class SettlementIndexerService {
	private readonly logger = new Logger(SettlementIndexerService.name);
	private failedRuns = 0;
	private retryAtMilliseconds = 0;

	constructor(
		private readonly entityManager: EntityManager,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly locks: RedisLockProvider,
		private readonly ingestion: SettlementIngestionService,
		private readonly alerts: SettlementAlertService,
		private readonly logs: SettlementLogReaderService,
		private readonly blockTime: ChainBlockTimeService,
		private readonly reorganizations: SettlementReorganizationService,
		private readonly pace: ChainPaceService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async indexConfirmedEvents(): Promise<void> {
		if (Date.now() < this.retryAtMilliseconds) return;
		await this.locks.runExclusive(
			SETTLEMENT_INDEXER.JOB,
			SETTLEMENT_INDEXER.LOCK_TTL_SECONDS,
			async () => {
				try {
					const lag = await this.indexRanges();
					if (lag > 0n) await this.pace.markActive();
					this.failedRuns = 0;
					this.retryAtMilliseconds = 0;
					await this.alerts.clear(SettlementAlertKind.ESCROW_INDEXER_FAILING);
					await this.alertWhenLagging(lag);
				} catch (error) {
					const delay = fullJitterBackoffMilliseconds(
						this.failedRuns,
						SETTLEMENT_INDEXER.BACKOFF
					);
					this.failedRuns += 1;
					this.retryAtMilliseconds = Date.now() + delay;
					this.logger.error(
						`Settlement indexing failed ${this.failedRuns} time(s) in a row; retrying in ${delay}ms`,
						error
					);
					await this.alertWhenFailing(error);
				}
			}
		);
	}

	private async alertWhenFailing(error: unknown): Promise<void> {
		if (this.failedRuns < SETTLEMENT_INDEXER.ALERT_AFTER_FAILED_RUNS) return;
		await this.alerts.raise(
			SettlementAlertKind.ESCROW_INDEXER_FAILING,
			`Settlement indexing has failed ${this.failedRuns} runs in a row, so deposits, claims, earnings and withdrawals are not being recorded: ${errorMessage(error)}`
		);
	}

	private async alertWhenLagging(lag: bigint): Promise<void> {
		if (lag <= SETTLEMENT_INDEXER.LAG_ALERT_BLOCKS) {
			await this.alerts.clear(SettlementAlertKind.ESCROW_INDEXER_LAGGING);
			return;
		}
		await this.alerts.raise(
			SettlementAlertKind.ESCROW_INDEXER_LAGGING,
			`Settlement indexing is ${lag} blocks behind the confirmed head; withdrawal deadlines may be missed until it catches up`
		);
	}

	private async indexRanges(): Promise<bigint> {
		const [head, settlementBlocks] = await Promise.all([
			this.client.getBlockNumber({ cacheTime: 0 }),
			this.blockTime.blocksFor(
				this.config.get('settlement.confirmationSeconds')
			),
		]);
		const confirmedHead = head - settlementBlocks;
		if (await this.isQuiet(confirmedHead)) return 0n;
		const bounds = await this.blockBounds(head, confirmedHead);
		if (!(await this.reorganizations.follow(head))) return 0n;
		const rangesPerRun = this.config.get('settlement.indexerRangesPerRun');
		let cursors = await this.contractCursors();
		let lag = 0n;
		for (let ranges = 0; ranges < rangesPerRun; ranges += 1) {
			const fromBlock = firstUnreadBlock(cursors, confirmedHead);
			if (fromBlock > confirmedHead) break;
			const range = {
				fromBlock,
				toBlock: minBigInt(
					confirmedHead,
					fromBlock + this.logs.maximumBlocks - 1n
				),
			};
			await this.indexRange(range, cursors, bounds);
			cursors = cursors.map((cursor) => ({
				...cursor,
				nextBlock: maxBigInt(cursor.nextBlock, range.toBlock + 1n),
			}));
			lag = confirmedHead - range.toBlock;
		}
		await this.entityManager
			.fork()
			.transactional((manager) =>
				this.ingestion.postSettled(
					manager,
					configuredEscrow(this.config),
					bounds
				)
			);
		return lag;
	}

	private async isQuiet(confirmedHead: bigint): Promise<boolean> {
		const unread = {
			fromBlock: firstUnreadBlock(await this.contractCursors(), confirmedHead),
			toBlock: confirmedHead,
		};
		if (blockCount(unread) >= this.logs.pageBlocks) return false;
		if (await this.ingestion.awaitsFinality(this.entityManager.fork())) {
			return false;
		}
		return (await this.logs.settlementLogs(unread)).length === 0;
	}

	private async blockBounds(
		head: bigint,
		confirmedHead: bigint
	): Promise<SettlementBlockBounds> {
		const [safe, finalized, largeDepositBlocks] = await Promise.all([
			this.client.getBlock({ blockTag: SAFE_BLOCK_TAG }),
			this.client.getBlock({ blockTag: FINALIZED_BLOCK_TAG }),
			this.blockTime.blocksFor(
				this.config.get('settlement.largeDepositConfirmationSeconds')
			),
		]);
		return {
			safeBlock: Number(minBigInt(confirmedHead, safe.number)),
			finalizedBlock: Number(
				minBigInt(head - largeDepositBlocks, finalized.number)
			),
		};
	}

	private async indexRange(
		range: BlockRange,
		cursors: readonly ContractCursor[],
		bounds: SettlementBlockBounds
	): Promise<void> {
		const pages: SettlementContractPage[] = cursors
			.filter(({ nextBlock }) => nextBlock <= range.toBlock)
			.map(({ contract, nextBlock }) => ({ contract, fromBlock: nextBlock }));
		const rangeHash = await this.blockHash(range.toBlock);
		const logs = await this.logs.settlementLogs(range);
		const blockTimestamps = await this.logs.blockTimestamps(
			logs.map(({ log }) => log)
		);
		if ((await this.blockHash(range.toBlock)) !== rangeHash) {
			throw new Error(
				`The settlement chain was reorganized while blocks ${range.fromBlock} to ${range.toBlock} were read`
			);
		}
		await this.entityManager.fork().transactional((manager) =>
			this.ingestion.ingest(manager, {
				escrow: configuredEscrow(this.config),
				range,
				rangeHash,
				pages,
				logs,
				blockTimestamps,
				bounds,
			})
		);
	}

	private async blockHash(blockNumber: bigint): Promise<Hash> {
		return (await this.client.getBlock({ blockNumber })).hash;
	}

	private async contractCursors(): Promise<ContractCursor[]> {
		const contracts = settlementContracts(this.config);
		const stored = await this.entityManager.fork().find(SettlementChainCursor, {
			chainId: configuredEscrow(this.config).chainId,
			contractAddress: {
				$in: contracts.map(({ contractAddress }) => contractAddress),
			},
		});
		return contracts.map((contract) => {
			const cursor = stored.find(
				({ contractAddress }) => contractAddress === contract.contractAddress
			);
			return {
				contract,
				nextBlock: cursor
					? BigInt(cursor.lastIndexedBlock) + 1n
					: contract.deploymentBlock,
			};
		});
	}
}
