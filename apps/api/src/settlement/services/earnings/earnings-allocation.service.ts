/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { snapflowSupplierPayoutsAbi } from '@snapflow/contracts/payouts';
import {
	type Address,
	isAddressEqual,
	parseEventLogs,
	type TransactionReceipt,
} from 'viem';
import { BillingLedgerService } from '../../../billing/services/ledger/billing-ledger.service';
import { LEDGER_REFERENCE_SEPARATOR } from '../../constants/collection.constants';
import { PaymentChannelCharge } from '../../entities/channels/payment-channel-charge.entity';
import { EarningsAllocation } from '../../entities/earnings/earnings-allocation.entity';
import type { EarningsPosting } from '../../entities/earnings/earnings-posting.entity';
import { EarningsPostingItem } from '../../entities/earnings/earnings-posting-item.entity';
import { HostOffset } from '../../entities/earnings/host-offset.entity';
import type { PlannedPostingItem } from '../../types/earnings.types';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import { chainTimestamp } from '../../utils/escrow/escrow-event-record.util';
import { unpostedSupplyReleasePosting } from '../../utils/ledger/settlement-posting.util';

@Injectable()
export class EarningsAllocationService {
	private readonly logger = new Logger(EarningsAllocationService.name);

	constructor(private readonly ledger: BillingLedgerService) {}

	async applyOffsetOnly(
		manager: EntityManager,
		items: readonly PlannedPostingItem[],
		now: Date
	): Promise<void> {
		for (const item of items) {
			await this.applyItem(manager, item, randomUUID(), now);
		}
	}

	async confirm(
		manager: EntityManager,
		posting: EarningsPosting,
		receipt: TransactionReceipt,
		payouts: Address,
		now: Date
	): Promise<void> {
		const unlocks = new Map(
			parseEventLogs({
				abi: snapflowSupplierPayoutsAbi,
				eventName: 'PostingRecorded',
				logs: receipt.logs.filter(({ address }) =>
					isAddressEqual(address, payouts)
				),
			})
				.filter(({ args }) => args.collectionRef === posting.collectionRef)
				.map(({ args }) => [
					args.host.toLowerCase(),
					chainTimestamp(args.unlockAt),
				])
		);
		for (const item of posting.plan) {
			const unlockAt = unlocks.get(item.hostAddress.toLowerCase());
			if (!unlockAt) {
				throw new Error(
					`Earnings posting ${posting.id} recorded no posting for host ${item.hostAddress}`
				);
			}
			const recorded = manager.create(EarningsPostingItem, {
				id: randomUUID(),
				postingId: posting.id,
				hostAddress: item.hostAddress,
				hostOrganizationId: item.hostOrganizationId,
				machineId: item.machineId,
				amountMicroUsd: item.amountMicroUsd,
				unlockAt,
			});
			for (const allocation of item.allocations) {
				manager.create(EarningsAllocation, {
					postingItemId: recorded.id,
					chargeId: allocation.chargeId,
					amountMicroUsd: allocation.amountMicroUsd,
				});
			}
			await this.applyItem(
				manager,
				item,
				[posting.id, item.hostAddress].join(LEDGER_REFERENCE_SEPARATOR),
				now
			);
		}
	}

	private async applyItem(
		manager: EntityManager,
		item: PlannedPostingItem,
		reference: string,
		now: Date
	): Promise<void> {
		const charges = await manager.find(
			PaymentChannelCharge,
			{ id: { $in: item.allocations.map(({ chargeId }) => chargeId) } },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		const byId = new Map(charges.map((charge) => [charge.id, charge]));
		for (const { chargeId, amountMicroUsd } of item.allocations) {
			const charge = byId.get(chargeId);
			if (!charge) throw new Error(`Allocated charge ${chargeId} is missing`);
			const posted = microUsd(charge.postedMicroUsd) + BigInt(amountMicroUsd);
			charge.postedMicroUsd = posted.toString();
			if (posted > microUsd(charge.supplyCostMicroUsd)) {
				this.logger.error(
					`Charge ${chargeId} was posted ${posted} micro-USD to host ${item.hostAddress}, above its supply cost of ${charge.supplyCostMicroUsd} micro-USD, which fell after the posting was planned; the supply cost follows what was posted`
				);
				charge.supplyCostMicroUsd = posted.toString();
			}
		}
		let netted = 0n;
		for (const { hostOffsetId, amountMicroUsd } of item.offsets) {
			const offset = await manager.findOneOrFail(
				HostOffset,
				{ id: hostOffsetId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			const taken = BigInt(amountMicroUsd);
			offset.remainingMicroUsd = (
				microUsd(offset.remainingMicroUsd) - taken
			).toString();
			netted += taken;
		}
		const [firstCharge] = item.allocations;
		if (netted === 0n || !firstCharge) return;
		await this.ledger.post(
			manager,
			unpostedSupplyReleasePosting({
				reference,
				hostOrganizationId: item.hostOrganizationId,
				chargeId: firstCharge.chargeId,
				amountMicroUsd: netted,
				at: now,
			})
		);
	}
}
