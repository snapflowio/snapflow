/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Inject, Injectable } from '@nestjs/common';
import type { PublicClient } from 'viem';
import { RefreshingValue } from '../../../common/utils/concurrency/refreshing-value.util';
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
}

const GENESIS_READING: BlockTimeReading = {
	sampledBlocks: 1n,
	spanSeconds: 1n,
};

@Injectable()
export class ChainBlockTimeService {
	private readonly reading = new RefreshingValue(
		"the settlement chain's block time",
		() => this.read(),
		CHAIN_BLOCK_TIME.REFRESH_MILLISECONDS
	);

	constructor(
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient
	) {}

	async blocksFor(seconds: number): Promise<bigint> {
		if (seconds <= 0) return 0n;
		const { sampledBlocks, spanSeconds } = await this.reading.get();
		return ceilDivide(
			BigInt(seconds) * sampledBlocks,
			maxBigInt(spanSeconds, 1n)
		);
	}

	private async read(): Promise<BlockTimeReading> {
		const head = await this.client.getBlock({ blockTag: 'latest' });
		const sampledBlocks = minBigInt(
			CHAIN_BLOCK_TIME.SAMPLE_BLOCKS,
			head.number
		);
		if (sampledBlocks === 0n) return GENESIS_READING;
		const past = await this.client.getBlock({
			blockNumber: head.number - sampledBlocks,
		});
		return { sampledBlocks, spanSeconds: head.timestamp - past.timestamp };
	}
}
