/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Inject, Injectable } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import type { PublicClient } from 'viem';
import { RefreshingValue } from '../../../common/utils/concurrency/refreshing-value.util';
import { maxBigInt } from '../../../common/utils/fixed-point.util';
import {
	CHAIN_CLOCK_REFRESH_MILLISECONDS,
	SETTLEMENT_PUBLIC_CLIENT,
} from '../../constants/settlement.constants';

interface ChainClockReading {
	reachedSeconds: bigint;
	offsetMilliseconds: number;
}

@Injectable()
export class ChainClockService {
	private latestSeconds = 0n;
	private readonly offset = new RefreshingValue(
		"the settlement chain's clock offset",
		() => this.read(),
		CHAIN_CLOCK_REFRESH_MILLISECONDS.OFFSET
	);
	private readonly reached = new RefreshingValue(
		"the settlement chain's latest block time",
		() => this.read(),
		CHAIN_CLOCK_REFRESH_MILLISECONDS.REACHED
	);

	constructor(
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient
	) {}

	async now(): Promise<Date> {
		const { offsetMilliseconds } = await this.offset.get();
		return new Date(Date.now() + offsetMilliseconds);
	}

	async reachedSeconds(): Promise<bigint> {
		return (await this.reached.get()).reachedSeconds;
	}

	private async read(): Promise<ChainClockReading> {
		const { timestamp } = await this.client.getBlock({ blockTag: 'latest' });
		this.latestSeconds = maxBigInt(timestamp, this.latestSeconds);
		return {
			reachedSeconds: this.latestSeconds,
			offsetMilliseconds:
				Number(this.latestSeconds) * MILLISECONDS_PER_SECOND - Date.now(),
		};
	}
}
