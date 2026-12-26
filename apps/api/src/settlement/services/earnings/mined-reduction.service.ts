/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Inject, Injectable } from '@nestjs/common';
import { snapflowSupplierPayoutsAbi } from '@snapflow/contracts/payouts';
import { isAddressEqual, type PublicClient, parseEventLogs } from 'viem';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import {
	type IndexedReduction,
	indexedReductions,
	payoutsIndexedThrough,
} from '../../queries/earnings/indexed-earnings-events.query';
import type { PendingReduction } from '../../queries/earnings/pending-reductions.query';
import { configuredPayouts } from '../../utils/escrow/escrow-identity.util';
import { receiptMinedBy } from '../../utils/transaction-receipt.util';
import { SettlementLogReaderService } from '../events/settlement-log-reader.service';

const NOTHING_TAKEN = 0n;

function referenceKey({
	hostAddress,
	ref,
}: Pick<PendingReduction, 'hostAddress' | 'ref'>): string {
	return `${hostAddress.toLowerCase()}:${ref.toLowerCase()}`;
}

@Injectable()
export class MinedReductionService {
	constructor(
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly logs: SettlementLogReaderService
	) {}

	async taken<Reduction extends PendingReduction>(
		manager: EntityManager,
		pending: readonly Reduction[],
		blockNumber: bigint
	): Promise<Map<Reduction, bigint>> {
		const taken = new Map<Reduction, bigint>();
		const unseen: Reduction[] = [];
		for (const reduction of pending) {
			if (reduction.transactionHashes.length === 0) continue;
			const amount = await this.takenBySent(reduction, blockNumber);
			if (amount === null) unseen.push(reduction);
			else taken.set(reduction, amount);
		}
		if (unseen.length === 0) return taken;
		const referenced = await this.reducedByReference(
			manager,
			unseen,
			blockNumber
		);
		for (const reduction of unseen) {
			const amount = referenced.get(referenceKey(reduction));
			if (amount !== undefined) taken.set(reduction, amount);
		}
		return taken;
	}

	private async takenBySent(
		reduction: PendingReduction,
		blockNumber: bigint
	): Promise<bigint | null> {
		const payouts = configuredPayouts(this.config).contractAddress;
		for (const hash of reduction.transactionHashes) {
			const receipt = await receiptMinedBy(this.client, hash, blockNumber);
			if (receipt === null) continue;
			const reduced = parseEventLogs({
				abi: snapflowSupplierPayoutsAbi,
				eventName: 'EarningsReduced',
				logs: receipt.logs.filter(({ address }) =>
					isAddressEqual(address, payouts)
				),
			}).find(
				({ args }) =>
					args.ref === reduction.ref &&
					isAddressEqual(args.host, reduction.hostAddress)
			);
			return reduced?.args.amount ?? NOTHING_TAKEN;
		}
		return null;
	}

	private async reducedByReference(
		manager: EntityManager,
		reductions: readonly PendingReduction[],
		blockNumber: bigint
	): Promise<Map<string, bigint>> {
		const payouts = configuredPayouts(this.config);
		const refs = reductions.map(({ ref }) => ref);
		const indexedThrough = await payoutsIndexedThrough(manager, payouts);
		const indexed = await indexedReductions(
			manager,
			payouts,
			refs,
			blockNumber
		);
		const fromBlock =
			indexedThrough === null
				? BigInt(this.config.get('settlement.supplierPayoutsDeploymentBlock'))
				: indexedThrough + 1n;
		const unindexed: IndexedReduction[] =
			fromBlock > blockNumber
				? []
				: (
						await this.logs.read({ fromBlock, toBlock: blockNumber }, (page) =>
							this.client.getContractEvents({
								address: payouts.contractAddress,
								abi: snapflowSupplierPayoutsAbi,
								eventName: 'EarningsReduced',
								args: { ref: refs },
								strict: true,
								...page,
							})
						)
					).map(({ args }) => ({
						hostAddress: args.host,
						ref: args.ref,
						amountMicroUsd: args.amount,
					}));
		const taken = new Map<string, bigint>();
		for (const reduced of [...indexed, ...unindexed]) {
			const key = referenceKey(reduced);
			if (!taken.has(key)) taken.set(key, reduced.amountMicroUsd);
		}
		return taken;
	}
}
