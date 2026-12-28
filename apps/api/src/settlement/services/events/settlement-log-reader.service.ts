/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Inject, Injectable, Logger } from '@nestjs/common';
import { BlockNotFoundError, type PublicClient } from 'viem';
import { minBigInt } from '../../../common/utils/fixed-point.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { ESCROW_LOG_RANGE } from '../../constants/escrow.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import type { SettlementLog } from '../../types/escrow.types';
import type { BlockRange } from '../../utils/escrow/block-range.util';
import { chainTimestamp } from '../../utils/escrow/escrow-event-record.util';
import { settlementContracts } from '../../utils/escrow/escrow-identity.util';
import {
	blockCount,
	narrowedLogRange,
} from '../../utils/escrow/log-range-error.util';
import {
	decodeSettlementLogs,
	type MinedLog,
} from '../../utils/events/settlement-log-decoding.util';

type ProviderLimit = Readonly<{ blocks: bigint; expiresAt: number }>;

type BlockLog = Pick<MinedLog, 'blockNumber' | 'blockHash'>;

@Injectable()
export class SettlementLogReaderService {
	private readonly logger = new Logger(SettlementLogReaderService.name);
	private providerLimit: ProviderLimit | null = null;
	private successes = 0;
	private blocks: bigint;

	constructor(
		private readonly config: TypedConfigService,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient
	) {
		this.blocks = this.maximumBlocks;
	}

	get maximumBlocks(): bigint {
		return BigInt(this.config.get('settlement.logBlockRange'));
	}

	get pageBlocks(): bigint {
		if (this.providerLimit && this.providerLimit.expiresAt <= Date.now()) {
			this.providerLimit = null;
		}
		return this.providerLimit
			? minBigInt(this.blocks, this.providerLimit.blocks)
			: this.blocks;
	}

	async settlementLogs(window: BlockRange): Promise<SettlementLog[]> {
		const contracts = settlementContracts(this.config);
		const address = contracts.map(({ contractAddress }) => contractAddress);
		return decodeSettlementLogs(
			contracts,
			await this.read(window, (page) =>
				this.client.getLogs({ address, ...page })
			)
		);
	}

	async read<Log>(
		window: BlockRange,
		fetch: (range: BlockRange) => Promise<readonly Log[]>
	): Promise<Log[]> {
		const logs: Log[] = [];
		let fromBlock = window.fromBlock;
		while (fromBlock <= window.toBlock) {
			const range = {
				fromBlock,
				toBlock: minBigInt(window.toBlock, fromBlock + this.pageBlocks - 1n),
			};
			let page: readonly Log[];
			try {
				page = await fetch(range);
			} catch (error) {
				this.narrow(error, range);
				continue;
			}
			logs.push(...page);
			this.recordSuccess();
			fromBlock = range.toBlock + 1n;
		}
		return logs;
	}

	async blockTimestamps(logs: readonly BlockLog[]): Promise<Map<bigint, Date>> {
		const timestamps = new Map<bigint, Date>();
		for (const log of logs) {
			if (timestamps.has(log.blockNumber)) continue;
			const block = await this.client.getBlock({
				blockNumber: log.blockNumber,
			});
			if (block.hash !== log.blockHash) {
				throw new BlockNotFoundError({ blockHash: log.blockHash });
			}
			timestamps.set(log.blockNumber, chainTimestamp(block.timestamp));
		}
		return timestamps;
	}

	private narrow(error: unknown, range: BlockRange): void {
		const narrowing = narrowedLogRange(error, range);
		if (!narrowing) throw error;
		this.blocks = narrowing.blocks;
		this.successes = 0;
		if (narrowing.providerLimit) {
			this.providerLimit = {
				blocks: narrowing.blocks,
				expiresAt: Date.now() + ESCROW_LOG_RANGE.providerLimitMilliseconds,
			};
		}
		this.logger.warn(
			`The settlement RPC rejected eth_getLogs over ${blockCount(range)} blocks; retrying ${narrowing.blocks} blocks at a time${narrowing.providerLimit ? ' as the provider suggested' : ''}`
		);
	}

	private recordSuccess(): void {
		this.successes += 1;
		if (
			this.successes < ESCROW_LOG_RANGE.successesBeforeGrowth ||
			this.blocks >= this.maximumBlocks
		) {
			return;
		}
		this.successes = 0;
		this.blocks = minBigInt(
			this.maximumBlocks,
			this.blocks * ESCROW_LOG_RANGE.growthFactor
		);
	}
}
