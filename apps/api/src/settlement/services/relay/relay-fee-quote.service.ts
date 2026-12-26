/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Inject, Injectable } from '@nestjs/common';
import type { Address, Hex, PublicClient, ReadContractReturnType } from 'viem';
import { estimateL1Fee } from 'viem/op-stack';
import { ceilDivide } from '../../../common/utils/fixed-point.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { chainlinkAggregatorAbi } from '../../constants/chainlink.constants';
import { ETH_USD_FEED_MAXIMUM_AGE_SECONDS } from '../../constants/host-payouts.constants';
import {
	RELAY_FEE_POLICY,
	SETTLEMENT_PUBLIC_CLIENT,
} from '../../constants/settlement.constants';
import { chainSeconds } from '../../utils/escrow/escrow-amount.util';
import {
	type EthUsdPrice,
	gasCostMicroUsd,
	type RelayPricing,
	withMargin,
} from '../../utils/relay/gas-cost.util';
import { ChainClockService } from '../escrow/chain-clock.service';

const FIXED_PRICE_DECIMALS = 0;

export interface PricedTransaction {
	account: Address;
	to: Address;
	data: Hex;
	gas: bigint;
}

type FeedDecimals = ReadContractReturnType<
	typeof chainlinkAggregatorAbi,
	'decimals'
>;

@Injectable()
export class RelayFeeQuoteService {
	private feedDecimals: Promise<FeedDecimals> | null = null;

	constructor(
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly chainClock: ChainClockService
	) {}

	async pricing(): Promise<RelayPricing> {
		const [weiPerGas, ethUsd] = await Promise.all([
			this.client.getGasPrice(),
			this.ethUsd(),
		]);
		return {
			weiPerGas,
			ethUsd,
			marginBasisPoints: BigInt(RELAY_FEE_POLICY.MARGIN_BASIS_POINTS),
		};
	}

	async transactionPricing(
		transaction: PricedTransaction
	): Promise<RelayPricing> {
		const [pricing, l1FeeWei] = await Promise.all([
			this.pricing(),
			this.l1FeeWei(transaction),
		]);
		return {
			...pricing,
			weiPerGas: pricing.weiPerGas + ceilDivide(l1FeeWei, transaction.gas),
		};
	}

	cost(gas: bigint, pricing: RelayPricing): bigint {
		return withMargin(gasCostMicroUsd(gas, pricing), pricing.marginBasisPoints);
	}

	private l1FeeWei(transaction: PricedTransaction): Promise<bigint> {
		if (!this.client.chain?.contracts?.gasPriceOracle) {
			return Promise.resolve(0n);
		}
		return estimateL1Fee(this.client, { ...transaction, chain: undefined });
	}

	private async ethUsd(): Promise<EthUsdPrice> {
		const { feedAddress, fixedPriceUsd } = this.config.get(
			'settlement.ethUsdPrice'
		);
		if (feedAddress === null) {
			return {
				answer: BigInt(fixedPriceUsd),
				decimals: FIXED_PRICE_DECIMALS,
			};
		}
		const feed = { address: feedAddress, abi: chainlinkAggregatorAbi } as const;
		const [decimals, [, answer, , updatedAt], chainNow] = await Promise.all([
			this.decimalsOf(feed),
			this.client.readContract({ ...feed, functionName: 'latestRoundData' }),
			this.chainClock.now(),
		]);
		const age = chainSeconds(chainNow) - updatedAt;
		if (answer <= 0n || age > BigInt(ETH_USD_FEED_MAXIMUM_AGE_SECONDS)) {
			throw new Error(
				`The ETH/USD feed at ${feedAddress} answered ${answer}, ${age} seconds old`
			);
		}
		return { answer, decimals };
	}

	private decimalsOf(feed: {
		address: Address;
		abi: typeof chainlinkAggregatorAbi;
	}): Promise<FeedDecimals> {
		if (!this.feedDecimals) {
			const decimals = this.client.readContract({
				...feed,
				functionName: 'decimals',
			});
			this.feedDecimals = decimals;
			decimals.catch(() => {
				if (this.feedDecimals === decimals) this.feedDecimals = null;
			});
		}
		return this.feedDecimals;
	}
}
