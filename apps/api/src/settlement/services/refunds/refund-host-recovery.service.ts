/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, QueryOrder } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable, Logger } from '@nestjs/common';
import type { Address } from 'viem';
import { BillingLedgerService } from '../../../billing/services/ledger/billing-ledger.service';
import { maxBigInt, minBigInt } from '../../../common/utils/fixed-point.util';
import { LEDGER_REFERENCE_SEPARATOR } from '../../constants/collection.constants';
import { RefundErrorCode } from '../../constants/earnings.constants';
import { PaymentChannelCharge } from '../../entities/channels/payment-channel-charge.entity';
import { EarningsReduction } from '../../entities/earnings/earnings-reduction.entity';
import { HostOffset } from '../../entities/earnings/host-offset.entity';
import type { CustomerRefund } from '../../entities/refunds/customer-refund.entity';
import { CustomerRefundLine } from '../../entities/refunds/customer-refund-line.entity';
import type { EarningsReductionReason } from '../../enums/earnings/earnings-reduction-reason.enum';
import {
	lockEarningsPlan,
	type PlannedSubjects,
	postingInFlightFor,
} from '../../queries/earnings/earnings-plan-lock.query';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import {
	supplyAccrualRestorePosting,
	unpostedSupplyReleasePosting,
} from '../../utils/ledger/settlement-posting.util';
import { EarningsReductionService } from '../earnings/earnings-reduction.service';

const CANCELLED_REFERENCE = 'cancelled';
const NOTHING_TAKEN = '0';

export interface HostRecoverySource {
	reason: EarningsReductionReason;
	createdByUserId: string | null;
}

interface HostReclaim {
	hostAddress: Address;
	hostOrganizationId: string;
	chargeIds: string[];
	amountMicroUsd: bigint;
}

interface LedgerMove {
	chargeId: string;
	amountMicroUsd: bigint;
}

function add(amount: string, delta: bigint): string {
	return (microUsd(amount) + delta).toString();
}

function addMove(
	moves: Map<string, LedgerMove>,
	hostOrganizationId: string,
	chargeId: string,
	amountMicroUsd: bigint
): void {
	if (amountMicroUsd <= 0n) return;
	const move = moves.get(hostOrganizationId) ?? {
		chargeId,
		amountMicroUsd: 0n,
	};
	move.amountMicroUsd += amountMicroUsd;
	moves.set(hostOrganizationId, move);
}

function hostShare(
	line: Pick<CustomerRefundLine, 'supplyReleasedMicroUsd' | 'reclaimedMicroUsd'>
): bigint {
	return (
		microUsd(line.supplyReleasedMicroUsd) + microUsd(line.reclaimedMicroUsd)
	);
}

@Injectable()
export class RefundHostRecoveryService {
	private readonly logger = new Logger(RefundHostRecoveryService.name);

	constructor(
		private readonly ledger: BillingLedgerService,
		private readonly reductions: EarningsReductionService
	) {}

	async guard(
		manager: EntityManager,
		subjects: PlannedSubjects
	): Promise<void> {
		if (!(await this.settled(manager, subjects))) {
			throw new ConflictException({
				code: RefundErrorCode.REFUND_RECOVERY_IN_FLIGHT,
				message:
					'A host earnings posting for these charges is being confirmed on chain; try again in a few minutes',
			});
		}
	}

	async settled(
		manager: EntityManager,
		subjects: PlannedSubjects
	): Promise<boolean> {
		if (
			subjects.chargeIds.length === 0 &&
			subjects.hostOffsetIds.length === 0
		) {
			return true;
		}
		await lockEarningsPlan(manager);
		return !(await postingInFlightFor(manager, subjects));
	}

	async take(
		manager: EntityManager,
		refund: Pick<CustomerRefund, 'id'>,
		source: HostRecoverySource | null,
		charges: ReadonlyMap<string, PaymentChannelCharge>,
		lines: readonly CustomerRefundLine[],
		now: Date,
		reference: string = refund.id
	): Promise<bigint> {
		const released = new Map<string, LedgerMove>();
		const reclaims = new Map<Address, HostReclaim>();
		for (const line of lines) {
			const charge = charges.get(line.chargeId);
			if (!charge)
				throw new Error(`Refunded charge ${line.chargeId} is missing`);
			const supplyReleased = microUsd(line.supplyReleasedMicroUsd);
			const reclaimed = microUsd(line.reclaimedMicroUsd);
			manager.assign(charge, {
				refundedMicroUsd: add(
					charge.refundedMicroUsd,
					microUsd(line.amountMicroUsd)
				),
				supplyReleasedMicroUsd: add(
					charge.supplyReleasedMicroUsd,
					supplyReleased
				),
				supplyCostMicroUsd: add(charge.supplyCostMicroUsd, -supplyReleased),
				reclaimedMicroUsd: add(charge.reclaimedMicroUsd, reclaimed),
			});
			const { hostAddress, hostOrganizationId } = line;
			if (hostAddress === null || hostOrganizationId === null) continue;
			addMove(released, hostOrganizationId, charge.id, supplyReleased);
			if (reclaimed <= 0n) continue;
			const reclaim = reclaims.get(hostAddress) ?? {
				hostAddress,
				hostOrganizationId,
				chargeIds: [],
				amountMicroUsd: 0n,
			};
			reclaim.chargeIds.push(charge.id);
			reclaim.amountMicroUsd += reclaimed;
			reclaims.set(hostAddress, reclaim);
		}
		await manager.flush();
		for (const [hostOrganizationId, move] of released) {
			await this.ledger.post(
				manager,
				unpostedSupplyReleasePosting({
					reference: [reference, hostOrganizationId].join(
						LEDGER_REFERENCE_SEPARATOR
					),
					hostOrganizationId,
					at: now,
					...move,
				})
			);
		}
		let lockedMicroUsd = 0n;
		for (const reclaim of reclaims.values()) {
			if (source === null) {
				throw new Error(
					`Refund ${refund.id} reclaims host earnings without a reduction reason`
				);
			}
			const { reduction } = await this.reductions.reduce(manager, {
				...reclaim,
				reason: source.reason,
				customerRefundId: refund.id,
				sanctionsCaseId: null,
				createdByUserId: source.createdByUserId,
			});
			lockedMicroUsd += microUsd(reduction?.amountMicroUsd ?? NOTHING_TAKEN);
		}
		return lockedMicroUsd;
	}

	async reclaim(
		manager: EntityManager,
		charge: PaymentChannelCharge,
		amountMicroUsd: bigint,
		source: HostRecoverySource
	): Promise<void> {
		const { hostAddress, hostOrganizationId } = charge;
		if (hostAddress === null || hostOrganizationId === null) {
			throw new Error(
				`Charge ${charge.id} has no host to take posted earnings back from`
			);
		}
		charge.reclaimedMicroUsd = add(charge.reclaimedMicroUsd, amountMicroUsd);
		await manager.flush();
		await this.reductions.reduce(manager, {
			hostAddress,
			hostOrganizationId,
			chargeIds: [charge.id],
			amountMicroUsd,
			reason: source.reason,
			customerRefundId: null,
			sanctionsCaseId: null,
			createdByUserId: source.createdByUserId,
		});
	}

	async giveBack(
		manager: EntityManager,
		refund: Pick<CustomerRefund, 'id'>,
		now: Date
	): Promise<void> {
		const lines = await manager.find(
			CustomerRefundLine,
			{ customerRefundId: refund.id },
			{ orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } }
		);
		const offsets = await manager.find(
			HostOffset,
			{ customerRefundId: refund.id },
			{ fields: ['id'] }
		);
		await this.guard(manager, {
			chargeIds: lines
				.filter((line) => hostShare(line) > 0n)
				.map(({ chargeId }) => chargeId),
			hostOffsetIds: offsets.map(({ id }) => id),
		});
		const charges = new Map(
			(
				await manager.find(
					PaymentChannelCharge,
					{ id: { $in: lines.map(({ chargeId }) => chargeId) } },
					{
						orderBy: { startedAt: QueryOrder.ASC, id: QueryOrder.ASC },
						lockMode: LockMode.PESSIMISTIC_WRITE,
					}
				)
			).map((charge) => [charge.id, charge])
		);
		const recovered = await this.withdrawRecovery(manager, refund, now);
		const restored = new Map<string, LedgerMove>();
		for (const line of lines) {
			const charge = charges.get(line.chargeId);
			if (!charge)
				throw new Error(`Refunded charge ${line.chargeId} is missing`);
			const supplyReleased = microUsd(line.supplyReleasedMicroUsd);
			const reclaimed = microUsd(line.reclaimedMicroUsd);
			const returned =
				line.hostOrganizationId === null
					? 0n
					: minBigInt(reclaimed, recovered.get(line.hostOrganizationId) ?? 0n);
			manager.assign(charge, {
				refundedMicroUsd: add(
					charge.refundedMicroUsd,
					-microUsd(line.amountMicroUsd)
				),
				supplyReleasedMicroUsd: add(
					charge.supplyReleasedMicroUsd,
					-supplyReleased
				),
				supplyCostMicroUsd: minBigInt(
					microUsd(charge.supplyCostMicroUsd) + supplyReleased,
					maxBigInt(0n, microUsd(charge.priceMicroUsd))
				).toString(),
				reclaimedMicroUsd: add(charge.reclaimedMicroUsd, -reclaimed),
				postedMicroUsd: add(charge.postedMicroUsd, -returned),
			});
			if (line.hostOrganizationId === null) continue;
			recovered.set(
				line.hostOrganizationId,
				(recovered.get(line.hostOrganizationId) ?? 0n) - returned
			);
			addMove(
				restored,
				line.hostOrganizationId,
				charge.id,
				supplyReleased + returned
			);
		}
		await manager.flush();
		for (const [hostOrganizationId, move] of restored) {
			await this.ledger.post(
				manager,
				supplyAccrualRestorePosting({
					reference: [refund.id, hostOrganizationId, CANCELLED_REFERENCE].join(
						LEDGER_REFERENCE_SEPARATOR
					),
					hostOrganizationId,
					at: now,
					...move,
				})
			);
		}
		for (const [hostOrganizationId, left] of recovered) {
			if (left <= 0n) continue;
			this.logger.error(
				`Cancelled refund ${refund.id} recovered ${left} micro-USD more from host organization ${hostOrganizationId} than its lines reclaimed; that part was not returned`
			);
		}
	}

	private async withdrawRecovery(
		manager: EntityManager,
		refund: Pick<CustomerRefund, 'id'>,
		now: Date
	): Promise<Map<string, bigint>> {
		const recovered = new Map<string, bigint>();
		const recover = (hostOrganizationId: string, amountMicroUsd: bigint) =>
			recovered.set(
				hostOrganizationId,
				(recovered.get(hostOrganizationId) ?? 0n) + amountMicroUsd
			);
		const reductions = await manager.find(
			EarningsReduction,
			{ customerRefundId: refund.id },
			{ orderBy: { id: QueryOrder.ASC }, lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		for (const reduction of reductions) {
			if (reduction.reducedMicroUsd !== null) {
				recover(
					reduction.hostOrganizationId,
					microUsd(reduction.reducedMicroUsd)
				);
				continue;
			}
			if (reduction.transactionId !== null) {
				throw new ConflictException({
					code: RefundErrorCode.REFUND_RECOVERY_IN_FLIGHT,
					message:
						'A host earnings reduction of this refund is being confirmed on chain; try again in a few minutes',
				});
			}
			manager.assign(reduction, {
				reducedMicroUsd: NOTHING_TAKEN,
				settledAt: now,
			});
		}
		const offsets = await manager.find(
			HostOffset,
			{ customerRefundId: refund.id },
			{ orderBy: { id: QueryOrder.ASC }, lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		for (const offset of offsets) {
			recover(
				offset.hostOrganizationId,
				microUsd(offset.amountMicroUsd) - microUsd(offset.remainingMicroUsd)
			);
			offset.remainingMicroUsd = NOTHING_TAKEN;
		}
		return recovered;
	}
}
