/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Inject, Injectable, Logger } from '@nestjs/common';
import type { PublicClient } from 'viem';
import { errorMessage } from '../../../common/utils/error/error.util';
import {
	ceilDivide,
	maxBigInt,
	minBigInt,
} from '../../../common/utils/fixed-point.util';
import {
	CHAIN_BLOCK_TIME,
	SETTLEMENT_PUBLIC_CLIENT,
} from '../../constants/settlement.constants';

interface BlockTimeReading {
	sampledBlocks: bigint;
	spanSeconds: bigint;
	refreshAt: number;
}

const GENESIS_READING = { sampledBlocks: 1n, spanSeconds: 1n } as const;

@Injectable()
export class ChainBlockTimeService {
	private readonly logger = new Logger(ChainBlockTimeService.name);
	private reading: BlockTimeReading | null = null;
	private refreshing: Promise<BlockTimeReading> | null = null;

	constructor(
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient
	) {}

	async blocksFor(seconds: number): Promise<bigint> {
		if (seconds <= 0) return 0n;
		const { sampledBlocks, spanSeconds } = await this.current();
		return ceilDivide(
			BigInt(seconds) * sampledBlocks,
			maxBigInt(spanSeconds, 1n)
		);
	}

	private current(): Promise<BlockTimeReading> {
		if (this.reading && Date.now() < this.reading.refreshAt) {
			return Promise.resolve(this.reading);
		}
		this.refreshing ??= this.refresh().finally(() => {
			this.refreshing = null;
		});
		return this.reading ? Promise.resolve(this.reading) : this.refreshing;
	}

	private async refresh(): Promise<BlockTimeReading> {
		try {
			const head = await this.client.getBlock({ blockTag: 'latest' });
			const sampledBlocks = minBigInt(
				CHAIN_BLOCK_TIME.SAMPLE_BLOCKS,
				head.number
			);
			const refreshAt = Date.now() + CHAIN_BLOCK_TIME.REFRESH_MILLISECONDS;
			if (sampledBlocks === 0n) {
				this.reading = { ...GENESIS_READING, refreshAt };
				return this.reading;
			}
			const past = await this.client.getBlock({
				blockNumber: head.number - sampledBlocks,
			});
			this.reading = {
				sampledBlocks,
				spanSeconds: head.timestamp - past.timestamp,
				refreshAt,
			};
			return this.reading;
		} catch (error) {
			if (!this.reading) throw error;
			this.logger.warn(
				`Could not measure the settlement chain's block time; keeping its last reading: ${errorMessage(error)}`
			);
			this.reading = {
				...this.reading,
				refreshAt: Date.now() + CHAIN_BLOCK_TIME.REFRESH_MILLISECONDS,
			};
			return this.reading;
		}
	}
}
