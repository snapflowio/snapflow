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
import { BillingLedgerService } from '../../../billing/services/ledger/billing-ledger.service';
import { LEDGER_REFERENCE_SEPARATOR } from '../../constants/collection.constants';
import { METERING_CREDIT_NOTE } from '../../constants/earnings.constants';
import type { PaymentChannel } from '../../entities/channels/payment-channel.entity';
import { PaymentChannelCharge } from '../../entities/channels/payment-channel-charge.entity';
import { CustomerRefund } from '../../entities/refunds/customer-refund.entity';
import { EarningsReductionReason } from '../../enums/earnings/earnings-reduction-reason.enum';
import { CustomerRefundReason } from '../../enums/refunds/customer-refund-reason.enum';
import { CustomerRefundRemedy } from '../../enums/refunds/customer-refund-remedy.enum';
import { CustomerRefundStatus } from '../../enums/refunds/customer-refund-status.enum';
import type { ChargeAmounts } from '../../utils/channels/channel-charge.util';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import { supplyAccrualRestorePosting } from '../../utils/ledger/settlement-posting.util';
import {
	type MeteredOvercollection,
	meteredOvercollection,
} from '../../utils/refunds/customer-refund-plan.util';
import {
	createRefundLines,
	refundableCharge,
} from '../../utils/refunds/customer-refund-record.util';
import { PaymentChannelService } from '../channels/payment-channel.service';
import {
	type HostRecoverySource,
	RefundHostRecoveryService,
} from './refund-host-recovery.service';

const METERING_RECOVERY: HostRecoverySource = {
	reason: EarningsReductionReason.METERING_ERROR,
	createdByUserId: null,
};

function overcollection(charge: PaymentChannelCharge, metered: ChargeAmounts) {
	return meteredOvercollection(
		{
			...refundableCharge(charge),
			supplyReleasedMicroUsd: microUsd(charge.supplyReleasedMicroUsd),
		},
		metered
	);
}

@Injectable()
export class MeteringRefundService {
	private readonly logger = new Logger(MeteringRefundService.name);

	constructor(
		private readonly ledger: BillingLedgerService,
		private readonly channels: PaymentChannelService,
		private readonly recovery: RefundHostRecoveryService
	) {}

	due(charge: PaymentChannelCharge, amounts: ChargeAmounts): boolean {
		const over = overcollection(charge, amounts);
		return over.customerMicroUsd > 0n || over.overPostedMicroUsd > 0n;
	}

	async settle(
		manager: EntityManager,
		channel: PaymentChannel,
		metered: PaymentChannelCharge,
		amounts: ChargeAmounts,
		now: Date
	): Promise<boolean> {
		if (!this.due(metered, amounts)) return true;
		const subjects = { chargeIds: [metered.id], hostOffsetIds: [] };
		if (!(await this.recovery.settled(manager, subjects))) return false;
		const charge = await manager.findOneOrFail(
			PaymentChannelCharge,
			{ id: metered.id },
			{ lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true }
		);
		const over = overcollection(charge, amounts);
		if (over.customerMicroUsd === 0n && over.overPostedMicroUsd === 0n) {
			return true;
		}
		charge.supplyCostMicroUsd = over.supplyCostMicroUsd.toString();
		await manager.flush();
		await this.restoreAccrual(manager, charge, over.overPostedMicroUsd, now);
		if (over.customerMicroUsd > 0n) {
			await this.credit(manager, channel, charge, over, now);
		}
		const uncreditedMicroUsd = over.overPostedMicroUsd - over.hostMicroUsd;
		if (uncreditedMicroUsd > 0n) {
			await this.recovery.reclaim(
				manager,
				charge,
				uncreditedMicroUsd,
				METERING_RECOVERY
			);
			this.logger.warn(
				`Charge ${charge.id} of organization ${channel.customerOrganizationId} posted ${uncreditedMicroUsd} micro-USD to its host above the metered supply without collecting it from the customer; that part is taken back from the host`
			);
		}
		return true;
	}

	private async restoreAccrual(
		manager: EntityManager,
		charge: PaymentChannelCharge,
		overPostedMicroUsd: bigint,
		now: Date
	): Promise<void> {
		if (overPostedMicroUsd === 0n || charge.hostOrganizationId === null) return;
		await this.ledger.post(
			manager,
			supplyAccrualRestorePosting({
				reference: [charge.id, charge.hostOrganizationId].join(
					LEDGER_REFERENCE_SEPARATOR
				),
				hostOrganizationId: charge.hostOrganizationId,
				chargeId: charge.id,
				amountMicroUsd: overPostedMicroUsd,
				at: now,
			})
		);
	}

	private async credit(
		manager: EntityManager,
		channel: PaymentChannel,
		charge: PaymentChannelCharge,
		over: MeteredOvercollection,
		now: Date
	): Promise<void> {
		const refund = manager.create(CustomerRefund, {
			id: randomUUID(),
			customerOrganizationId: channel.customerOrganizationId,
			chargeIds: [charge.id],
			amountMicroUsd: over.customerMicroUsd.toString(),
			reason: CustomerRefundReason.METERING_ERROR,
			remedy: CustomerRefundRemedy.CREDIT,
			hostReductionMicroUsd: over.hostMicroUsd.toString(),
			marginMicroUsd: (over.customerMicroUsd - over.hostMicroUsd).toString(),
			unbilledMicroUsd: over.customerMicroUsd.toString(),
			status: CustomerRefundStatus.PAID,
			safeTransactionJson: null,
			treasuryTxHash: null,
			note: METERING_CREDIT_NOTE,
			requestedByUserId: null,
			createdAt: now,
			paidAt: now,
		});
		const lines = createRefundLines(
			manager,
			refund.id,
			[
				{
					chargeId: charge.id,
					hostAddress: charge.hostAddress,
					hostOrganizationId: charge.hostOrganizationId,
					amountMicroUsd: over.customerMicroUsd,
					supplyReleasedMicroUsd: 0n,
					reclaimedMicroUsd: over.hostMicroUsd,
				},
			],
			now
		);
		await manager.flush();
		await this.recovery.take(
			manager,
			refund,
			METERING_RECOVERY,
			new Map([[charge.id, charge]]),
			lines,
			now
		);
		await this.channels.recordCredit(
			manager,
			channel,
			over.customerMicroUsd,
			now
		);
		this.logger.warn(
			`Charge ${charge.id} of organization ${channel.customerOrganizationId} collected ${over.customerMicroUsd} micro-USD above its metered usage; refund ${refund.id} credits it and takes ${over.hostMicroUsd} micro-USD back from the host`
		);
	}
}
