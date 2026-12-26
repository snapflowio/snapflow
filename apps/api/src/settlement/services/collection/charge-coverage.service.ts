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
import {
	CHARGE_COVERAGE_PAGE_SIZE,
	LEDGER_REFERENCE_SEPARATOR,
} from '../../constants/collection.constants';
import type { PaymentChannel } from '../../entities/channels/payment-channel.entity';
import { PaymentChannelCharge } from '../../entities/channels/payment-channel-charge.entity';
import { lockUncoveredChargeIds } from '../../queries/collection/uncovered-charges.query';
import { allocateCollected } from '../../utils/collection/collection-allocation.util';
import { hostClaimMicroUsd } from '../../utils/earnings/earnings-allocation.util';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import { unpostedSupplyReleasePosting } from '../../utils/ledger/settlement-posting.util';

interface SupplyRelease {
	chargeId: string;
	amountMicroUsd: bigint;
}

function amounts(charge: PaymentChannelCharge) {
	return {
		id: charge.id,
		priceMicroUsd: microUsd(charge.priceMicroUsd),
		supplyCostMicroUsd: microUsd(charge.supplyCostMicroUsd),
		collectedMicroUsd: microUsd(charge.collectedMicroUsd),
		writtenOffMicroUsd: microUsd(charge.writtenOffMicroUsd),
		supplyReleasedMicroUsd: microUsd(charge.supplyReleasedMicroUsd),
	};
}

@Injectable()
export class ChargeCoverageService {
	constructor(private readonly ledger: BillingLedgerService) {}

	async collect(
		manager: EntityManager,
		channel: PaymentChannel
	): Promise<bigint> {
		const funded =
			microUsd(channel.claimedMicroUsd) + microUsd(channel.creditedMicroUsd);
		const unallocated = funded - microUsd(channel.allocatedMicroUsd);
		if (unallocated <= 0n) return 0n;
		const left = await this.cover(
			manager,
			channel.id,
			unallocated,
			(charge, taken) => {
				charge.collectedMicroUsd = (
					microUsd(charge.collectedMicroUsd) + taken
				).toString();
			}
		);
		channel.allocatedMicroUsd = (funded - left).toString();
		return left;
	}

	async writeOff(
		manager: EntityManager,
		paymentChannelId: string,
		amountMicroUsd: bigint,
		write: { reference: string; at: Date }
	): Promise<bigint> {
		const released = new Map<string, SupplyRelease>();
		const unallocated = await this.cover(
			manager,
			paymentChannelId,
			amountMicroUsd,
			(charge, taken) => {
				const before = hostClaimMicroUsd(amounts(charge));
				charge.writtenOffMicroUsd = (
					microUsd(charge.writtenOffMicroUsd) + taken
				).toString();
				const freed = before - hostClaimMicroUsd(amounts(charge));
				if (freed <= 0n || charge.hostOrganizationId === null) return;
				const release = released.get(charge.hostOrganizationId) ?? {
					chargeId: charge.id,
					amountMicroUsd: 0n,
				};
				release.amountMicroUsd += freed;
				released.set(charge.hostOrganizationId, release);
			}
		);
		for (const [hostOrganizationId, release] of released) {
			await this.ledger.post(
				manager,
				unpostedSupplyReleasePosting({
					reference: [write.reference, hostOrganizationId].join(
						LEDGER_REFERENCE_SEPARATOR
					),
					hostOrganizationId,
					chargeId: release.chargeId,
					amountMicroUsd: release.amountMicroUsd,
					at: write.at,
				})
			);
		}
		return unallocated;
	}

	private async cover(
		manager: EntityManager,
		paymentChannelId: string,
		amountMicroUsd: bigint,
		apply: (charge: PaymentChannelCharge, takenMicroUsd: bigint) => void
	): Promise<bigint> {
		let remaining = amountMicroUsd;
		while (remaining > 0n) {
			const ids = await lockUncoveredChargeIds(
				manager,
				paymentChannelId,
				CHARGE_COVERAGE_PAGE_SIZE
			);
			if (ids.length === 0) break;
			const charges = await manager.find(
				PaymentChannelCharge,
				{ id: { $in: ids } },
				{ orderBy: { startedAt: 'asc', id: 'asc' }, refresh: true }
			);
			const byId = new Map(charges.map((charge) => [charge.id, charge]));
			const { collections, unallocatedMicroUsd } = allocateCollected(
				charges.map(amounts),
				remaining
			);
			for (const { chargeId, amountMicroUsd: taken } of collections) {
				const charge = byId.get(chargeId);
				if (charge) apply(charge, taken);
			}
			await manager.flush();
			if (unallocatedMicroUsd === remaining) break;
			remaining = unallocatedMicroUsd;
		}
		return remaining;
	}
}
