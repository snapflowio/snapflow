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
import { snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import { snapflowSupplierPayoutsAbi } from '@snapflow/contracts/payouts';
import { isAddressEqual, type PublicClient, parseEventLogs } from 'viem';
import { openConsumptionTaxMicroUsd } from '../../../billing/queries/ledger-balance.query';
import { minBigInt } from '../../../common/utils/fixed-point.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import {
	type RunningClaim,
	runningClaims,
} from '../../queries/collection/running-claims.query';
import {
	collectedOwedToHosts,
	type SentPosting,
	sentPostings,
} from '../../queries/earnings/host-owed.query';
import {
	blockedPositions,
	channelFunds,
	type MarginPendingReduction,
	marginPendingReductions,
	refundsAwaitingTreasury,
} from '../../queries/earnings/margin-reserves.query';
import { unbilledConsumptionTaxMicroUsd } from '../../queries/earnings/unbilled-consumption-tax.query';
import { organizationsWithServiceStopped } from '../../queries/sanctions/service-stopping-cases.query';
import {
	type MarginView,
	type MinedClaim,
	marginView,
	type ReductionInFlight,
	unrecordedClaimsMicroUsd,
} from '../../utils/earnings/spendable-margin.util';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import {
	configuredEscrow,
	configuredPayouts,
} from '../../utils/escrow/escrow-identity.util';
import { tokenBalance } from '../../utils/escrow/settlement-custody.util';
import { receiptMinedBy } from '../../utils/transaction-receipt.util';
import { SupplierAccountService } from '../payouts/supplier-account.service';
import { TreasuryTransferReaderService } from '../refunds/treasury-transfer-reader.service';
import { MinedReductionService } from './mined-reduction.service';

export type SpendableMargin = MarginView;

interface ChainMargin {
	freeMicroUsd: bigint;
	minedClaims: MinedClaim[];
	blockedSafeBalanceMicroUsd: bigint | null;
	minedPostingIds: string[];
}

@Injectable()
export class SpendableMarginService {
	constructor(
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly suppliers: SupplierAccountService,
		private readonly treasury: TreasuryTransferReaderService,
		private readonly minedReductions: MinedReductionService
	) {}

	async read(
		manager: EntityManager,
		exceptRefundId: string | null = null
	): Promise<SpendableMargin> {
		const now = await databaseNow(manager);
		const blockNumber = await this.client.getBlockNumber();
		const {
			freeMicroUsd,
			minedClaims,
			blockedSafeBalanceMicroUsd,
			minedPostingIds,
		} = await this.chainMargin(
			blockNumber,
			await sentPostings(manager),
			await runningClaims(manager)
		);
		const escrow = configuredEscrow(this.config);
		const funds = await channelFunds(
			manager,
			escrow,
			minedClaims.map(({ channelId }) => channelId)
		);
		const hosts = await collectedOwedToHosts(
			manager,
			escrow,
			now,
			minedPostingIds
		);
		return marginView({
			freeMicroUsd,
			claimedUnallocatedMicroUsd: unrecordedClaimsMicroUsd(
				minedClaims,
				funds.claimedMicroUsd
			),
			blockedSafeBalanceMicroUsd,
			hosts,
			stoppedOrganizationIds: await organizationsWithServiceStopped(
				manager,
				hosts.map(({ hostOrganizationId }) => hostOrganizationId)
			),
			blocked: await blockedPositions(manager),
			reductionsInFlight: await this.reductionsInFlight(
				manager,
				await marginPendingReductions(manager, exceptRefundId),
				blockNumber
			),
			consumptionTaxMicroUsd:
				(await openConsumptionTaxMicroUsd(manager)) +
				(await unbilledConsumptionTaxMicroUsd(manager, now)),
			refundsPendingMicroUsd: await this.refundsUnpaid(
				manager,
				exceptRefundId,
				blockNumber
			),
			prepaidMicroUsd: funds.prepaidMicroUsd,
		});
	}

	private async refundsUnpaid(
		manager: EntityManager,
		exceptRefundId: string | null,
		blockNumber: bigint
	): Promise<bigint> {
		const awaiting = await refundsAwaitingTreasury(manager, exceptRefundId);
		if (awaiting.length === 0) return 0n;
		const transfers = await this.treasury.unscanned(manager, blockNumber);
		let unpaid = 0n;
		for (const refund of awaiting) {
			if (await this.treasury.payment(manager, refund, transfers)) continue;
			unpaid += microUsd(refund.amountMicroUsd);
		}
		return unpaid;
	}

	private async reductionsInFlight(
		manager: EntityManager,
		pending: readonly MarginPendingReduction[],
		blockNumber: bigint
	): Promise<ReductionInFlight[]> {
		const taken = await this.minedReductions.taken(
			manager,
			pending,
			blockNumber
		);
		const locked = await this.suppliers.earningsMany(
			pending
				.filter((reduction) => !taken.has(reduction))
				.map(({ hostAddress }) => hostAddress),
			blockNumber
		);
		const left = new Map(
			[...locked].map(([host, earnings]) => [host, earnings.locked])
		);
		return pending.map((reduction) => {
			const mined = taken.get(reduction);
			const stillLocked = left.get(reduction.hostAddress) ?? 0n;
			const takenMicroUsd =
				mined ?? minBigInt(reduction.amountMicroUsd, stillLocked);
			if (mined === undefined) {
				left.set(reduction.hostAddress, stillLocked - takenMicroUsd);
			}
			return {
				sanctionsCaseId: reduction.sanctionsCaseId,
				reserved: reduction.reserved,
				mined: mined !== undefined,
				amountMicroUsd: reduction.amountMicroUsd,
				takenMicroUsd,
			};
		});
	}

	private async chainMargin(
		blockNumber: bigint,
		sent: readonly SentPosting[],
		claims: readonly RunningClaim[]
	): Promise<ChainMargin> {
		const payouts = {
			address: configuredPayouts(this.config).contractAddress,
			abi: snapflowSupplierPayoutsAbi,
		} as const;
		const freeMicroUsd = await this.client.readContract({
			...payouts,
			functionName: 'freeMargin',
			blockNumber,
		});
		const mined =
			sent.length === 0
				? []
				: await this.client.multicall({
						allowFailure: false,
						blockNumber,
						deployless: this.client.chain?.contracts?.multicall3 === undefined,
						contracts: sent.map(
							({ collectionRef }) =>
								({
									...payouts,
									functionName: 'posted',
									args: [collectionRef],
								}) as const
						),
					});
		const blockedSafe = this.config.get('sanctions.blockedPropertySafe');
		return {
			freeMicroUsd,
			minedClaims: await this.minedClaims(claims, blockNumber),
			blockedSafeBalanceMicroUsd: blockedSafe
				? await tokenBalance(
						this.client,
						this.config.get('settlement.usdcAddress'),
						blockedSafe,
						blockNumber
					)
				: null,
			minedPostingIds: sent.flatMap(({ id }, index) =>
				mined[index] ? [id] : []
			),
		};
	}

	private async minedClaims(
		claims: readonly RunningClaim[],
		blockNumber: bigint
	): Promise<MinedClaim[]> {
		const escrow = configuredEscrow(this.config).contractAddress;
		const mined: MinedClaim[] = [];
		for (const hash of claims.flatMap(
			({ transactionHashes }) => transactionHashes
		)) {
			const receipt = await receiptMinedBy(this.client, hash, blockNumber);
			if (receipt === null) continue;
			const logs = parseEventLogs({
				abi: snapflowEscrowAbi,
				eventName: 'Claimed',
				logs: receipt.logs.filter(({ address }) =>
					isAddressEqual(address, escrow)
				),
			});
			for (const { args } of logs) {
				mined.push({
					channelId: args.channelId,
					amountMicroUsd: args.amount,
					cumulativeMicroUsd: args.cumulativeAmount,
				});
			}
		}
		return mined;
	}
}
