/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Inject, Injectable } from '@nestjs/common';
import { snapflowDepositRouterAbi } from '@snapflow/contracts/escrow';
import { type Address, erc20Abi, type PublicClient } from 'viem';
import { toIsoStringOrNull } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import type { AutoSweepDto } from '../../dto/auto-sweep/auto-sweep.dto';
import { autoSweepState } from '../../queries/auto-sweep/auto-sweep-state.query';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import { configuredDepositRouter } from '../../utils/escrow/escrow-identity.util';

@Injectable()
export class AutoSweepService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient
	) {}

	async state(
		organizationId: string,
		walletAddress: Address | null
	): Promise<AutoSweepDto> {
		const [{ terms, operation }, holdings] = await Promise.all([
			autoSweepState(
				this.entityManager.fork(),
				configuredDepositRouter(this.config),
				organizationId,
				walletAddress
			),
			walletAddress ? this.holdings(walletAddress) : null,
		]);
		const moving =
			terms &&
			holdings &&
			holdings.sweepable >= microUsd(terms.minAmountMicroUsd)
				? holdings.sweepable
				: 0n;
		const failedOnTheseTerms =
			terms !== null &&
			(operation?.lastAttemptAt ?? terms.termsSetAt) > terms.termsSetAt;
		return {
			enabled: terms !== null,
			terms: terms && {
				reserve: terms.reserveMicroUsd,
				minAmount: terms.minAmountMicroUsd,
				maxRelayFee: terms.maxRelayFeeMicroUsd,
			},
			walletBalanceMicroUsd: (holdings?.balance ?? 0n).toString(),
			movingMicroUsd: moving.toString(),
			lastSweptAt: toIsoStringOrNull(terms?.lastSweptAt),
			lastAttemptAt: toIsoStringOrNull(operation?.lastAttemptAt),
			lastTransactionHash: operation?.lastTransactionHash ?? null,
			failure: (failedOnTheseTerms && operation?.failure) || null,
		};
	}

	private async holdings(
		walletAddress: Address
	): Promise<{ balance: bigint; sweepable: bigint }> {
		const [balance, sweepable] = await Promise.all([
			this.client.readContract({
				address: this.config.get('settlement.usdcAddress'),
				abi: erc20Abi,
				functionName: 'balanceOf',
				args: [walletAddress],
			}),
			this.client.readContract({
				address: this.config.get('settlement.depositRouterAddress'),
				abi: snapflowDepositRouterAbi,
				functionName: 'sweepableOf',
				args: [walletAddress],
			}),
		]);
		return { balance, sweepable };
	}
}
