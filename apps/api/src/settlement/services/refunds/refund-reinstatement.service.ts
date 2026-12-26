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
import { Injectable } from '@nestjs/common';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { LEDGER_REFERENCE_SEPARATOR } from '../../constants/collection.constants';
import { HOST_FUNDED_REFUND_REDUCTIONS } from '../../constants/earnings.constants';
import { PaymentChannel } from '../../entities/channels/payment-channel.entity';
import { PaymentChannelCharge } from '../../entities/channels/payment-channel-charge.entity';
import type { CustomerRefund } from '../../entities/refunds/customer-refund.entity';
import { CustomerRefundLine } from '../../entities/refunds/customer-refund-line.entity';
import { lockEarningsPlan } from '../../queries/earnings/earnings-plan-lock.query';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import { planRefund } from '../../utils/refunds/customer-refund-plan.util';
import {
	createRefundLines,
	plannedRefundTaxes,
	refundableCharge,
} from '../../utils/refunds/customer-refund-record.util';
import { RefundHostRecoveryService } from './refund-host-recovery.service';
import { RefundPaidService, type RefundPayment } from './refund-paid.service';

const REINSTATED_REFERENCE = 'reinstated';

@Injectable()
export class RefundReinstatementService {
	constructor(
		private readonly config: TypedConfigService,
		private readonly paid: RefundPaidService,
		private readonly recovery: RefundHostRecoveryService
	) {}

	async reinstate(
		manager: EntityManager,
		refund: CustomerRefund,
		payment: RefundPayment,
		now: Date
	): Promise<void> {
		const reductionReason = HOST_FUNDED_REFUND_REDUCTIONS.get(refund.reason);
		const charges = await this.charges(
			manager,
			refund,
			reductionReason !== undefined
		);
		const amountMicroUsd = microUsd(refund.amountMicroUsd);
		const plan = planRefund(
			charges.map(refundableCharge),
			amountMicroUsd,
			reductionReason !== undefined
		);
		await this.recovery.guard(manager, {
			chargeIds: plan.lines
				.filter(
					(line) => line.supplyReleasedMicroUsd + line.reclaimedMicroUsd > 0n
				)
				.map(({ chargeId }) => chargeId),
			hostOffsetIds: [],
		});
		await manager.nativeDelete(CustomerRefundLine, {
			customerRefundId: refund.id,
		});
		const lines = createRefundLines(manager, refund.id, plan.lines, now);
		manager.assign(refund, {
			hostReductionMicroUsd: plan.hostMicroUsd.toString(),
			marginMicroUsd: plan.marginMicroUsd.toString(),
			consumptionTaxes: await plannedRefundTaxes(
				manager,
				refund.customerOrganizationId,
				amountMicroUsd,
				plan.lines,
				now
			),
		});
		await this.recovery.take(
			manager,
			refund,
			reductionReason === undefined
				? null
				: {
						reason: reductionReason,
						createdByUserId: refund.requestedByUserId,
					},
			new Map(charges.map((charge) => [charge.id, charge])),
			lines,
			now,
			[refund.id, REINSTATED_REFERENCE].join(LEDGER_REFERENCE_SEPARATOR)
		);
		await this.paid.record(manager, refund, payment, now);
	}

	private async charges(
		manager: EntityManager,
		refund: CustomerRefund,
		hostFunded: boolean
	): Promise<PaymentChannelCharge[]> {
		if (refund.chargeIds.length === 0) return [];
		await manager.find(
			PaymentChannel,
			{
				...configuredEscrow(this.config),
				customerOrganizationId: refund.customerOrganizationId,
			},
			{
				fields: ['id'],
				orderBy: { id: QueryOrder.ASC },
				lockMode: LockMode.PESSIMISTIC_WRITE,
			}
		);
		if (hostFunded) await lockEarningsPlan(manager);
		return manager.find(
			PaymentChannelCharge,
			{ id: { $in: refund.chargeIds } },
			{
				orderBy: { startedAt: QueryOrder.ASC, id: QueryOrder.ASC },
				lockMode: LockMode.PESSIMISTIC_WRITE,
			}
		);
	}
}
