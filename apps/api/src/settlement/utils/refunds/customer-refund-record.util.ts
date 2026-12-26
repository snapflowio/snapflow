/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import type { EntityManager } from '@mikro-orm/postgresql';
import { BillingProfile } from '../../../billing/entities/billing-profile.entity';
import { chargeTaxCompositions } from '../../../billing/queries/charge-consumption-tax.query';
import { consumptionTaxOf } from '../../../billing/utils/billing-profile/consumption-tax.util';
import { refundConsumptionTaxes } from '../../../billing/utils/billing-profile/refund-consumption-tax.util';
import type { PaymentChannelCharge } from '../../entities/channels/payment-channel-charge.entity';
import { CustomerRefundLine } from '../../entities/refunds/customer-refund-line.entity';
import { microUsd } from '../escrow/escrow-amount.util';
import type {
	RefundableCharge,
	RefundLinePlan,
} from './customer-refund-plan.util';

export function refundableCharge(
	charge: PaymentChannelCharge
): RefundableCharge {
	return {
		id: charge.id,
		hostAddress: charge.hostAddress,
		hostOrganizationId: charge.hostOrganizationId,
		supplyCostMicroUsd: microUsd(charge.supplyCostMicroUsd),
		collectedMicroUsd: microUsd(charge.collectedMicroUsd),
		postedMicroUsd: microUsd(charge.postedMicroUsd),
		refundedMicroUsd: microUsd(charge.refundedMicroUsd),
		reclaimedMicroUsd: microUsd(charge.reclaimedMicroUsd),
	};
}

export function createRefundLines(
	manager: EntityManager,
	customerRefundId: string,
	lines: readonly RefundLinePlan[],
	now: Date
): CustomerRefundLine[] {
	return lines.map((line) =>
		manager.create(CustomerRefundLine, {
			id: randomUUID(),
			customerRefundId,
			chargeId: line.chargeId,
			hostOrganizationId: line.hostOrganizationId,
			hostAddress: line.hostAddress,
			amountMicroUsd: line.amountMicroUsd.toString(),
			supplyReleasedMicroUsd: line.supplyReleasedMicroUsd.toString(),
			reclaimedMicroUsd: line.reclaimedMicroUsd.toString(),
			createdAt: now,
		})
	);
}

export async function plannedRefundTaxes(
	manager: EntityManager,
	organizationId: string,
	amountMicroUsd: bigint,
	lines: readonly RefundLinePlan[],
	now: Date
) {
	return refundConsumptionTaxes({
		amountMicroUsd,
		lines,
		compositions: await chargeTaxCompositions(
			manager,
			lines.map(({ chargeId }) => chargeId)
		),
		customerTax: consumptionTaxOf(
			await manager.findOne(BillingProfile, { organizationId }),
			now
		),
	});
}
