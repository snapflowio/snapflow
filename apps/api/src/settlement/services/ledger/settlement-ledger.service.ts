/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { BillingLedgerService } from '../../../billing/services/ledger/billing-ledger.service';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	enqueueQuotaTierEvaluation,
	noticeKey,
} from '../../../notification/utils/notice-outbox.util';
import { QuotaTierEvents } from '../../../organization/constants/organization-quota-tier.constants';
import {
	DEPOSITED_EVENT,
	LARGE_DEPOSIT_THRESHOLD_CENTS,
} from '../../constants/escrow.constants';
import { SettlementEvent } from '../../entities/events/settlement-event.entity';
import {
	CUSTOMER_POSTED_EVENTS,
	HOST_POSTED_EVENTS,
	movesLedger,
	type SettlementBlockBounds,
	settlementEventPostable,
	settlementEventPosting,
	settlementEventReversal,
} from '../../utils/events/settlement-event-posting.util';

function chainOrder(left: SettlementEvent, right: SettlementEvent): number {
	return left.blockNumber - right.blockNumber || left.logIndex - right.logIndex;
}

@Injectable()
export class SettlementLedgerService {
	constructor(private readonly ledger: BillingLedgerService) {}

	async postAttributed(
		manager: EntityManager,
		events: readonly SettlementEvent[],
		bounds: SettlementBlockBounds | null
	): Promise<void> {
		const finality = {
			largeDepositMicroUsd: MicroUsd.fromCents(
				LARGE_DEPOSIT_THRESHOLD_CENTS
			).toBigInt(),
			bounds,
		};
		const ready = events
			.filter(
				(event) =>
					event.processedAt === null && settlementEventPostable(event, finality)
			)
			.sort(chainOrder);
		if (ready.length === 0) return;
		const processedAt = await databaseNow(manager);
		for (const event of ready) {
			await this.ledger.post(manager, settlementEventPosting(event));
			event.processedAt = processedAt;
			if (event.kind === DEPOSITED_EVENT && event.customerOrganizationId) {
				await enqueueQuotaTierEvaluation(
					manager,
					event.customerOrganizationId,
					noticeKey(
						QuotaTierEvents.EVALUATE,
						event.chainId,
						event.transactionHash,
						event.logIndex
					)
				);
			}
		}
	}

	async reverse(manager: EntityManager, event: SettlementEvent): Promise<void> {
		if (event.processedAt === null || !movesLedger(event)) return;
		await this.ledger.post(manager, settlementEventReversal(event));
	}

	async postSettled(
		manager: EntityManager,
		chainId: number,
		bounds: SettlementBlockBounds
	): Promise<void> {
		const waiting = await manager.find(SettlementEvent, {
			chainId,
			processedAt: null,
			blockNumber: { $lte: bounds.safeBlock },
			$or: [
				{
					kind: { $in: CUSTOMER_POSTED_EVENTS },
					customerOrganizationId: { $ne: null },
				},
				{
					kind: { $in: HOST_POSTED_EVENTS },
					hostOrganizationId: { $ne: null },
				},
				{ kind: { $nin: [...CUSTOMER_POSTED_EVENTS, ...HOST_POSTED_EVENTS] } },
			],
		});
		await this.postAttributed(manager, waiting, bounds);
	}
}
