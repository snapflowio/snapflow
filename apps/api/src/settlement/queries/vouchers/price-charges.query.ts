/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import {
	BillingEvidenceStatus,
	BillingLineSourceType,
} from '../../../billing/constants/billing.constants';
import { consumptionTaxRate } from '../../../billing/queries/billing-profile.query';
import { earlyFailedPeriods } from '../../../billing/queries/early-session-failure.query';
import { pricedPlacements } from '../../../billing/queries/placement-price.query';
import { openVolumeCharges } from '../../../billing/queries/volume-burn.query';
import { withConsumptionTax } from '../../../billing/utils/billing-profile/consumption-tax.util';
import {
	EFFECTIVE_BILLING_LINE_AMOUNT_SQL,
	EFFECTIVE_BILLING_LINE_SUPPLY_SQL,
	EFFECTIVE_BILLING_LINE_TAX_SQL,
} from '../../../billing/utils/line-item/billing-line-query.util';
import { usagePeriodCharge } from '../../../billing/utils/usage-period-charge.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import type { LinePrice } from '../../../marketplace/types/pricing.types';
import { WorkloadUsagePeriod } from '../../../usage/entities/workload-usage-period.entity';
import type { PaymentChannel } from '../../entities/channels/payment-channel.entity';
import { PaymentChannelCharge } from '../../entities/channels/payment-channel-charge.entity';
import { ChargeKind } from '../../enums/channels/charge-kind.enum';

export interface MeteredCharge {
	charge: PaymentChannelCharge;
	placementId: string | null;
	priceMicroUsd: MicroUsd;
	supplyCostMicroUsd: MicroUsd;
	reconciling: boolean;
}

interface BilledCharge {
	id: string;
	placementId: string | null;
	priceMicroUsd: string;
	supplyCostMicroUsd: string;
	reconciling: boolean;
}

interface Accrual {
	placementPriceId: string;
	price: LinePrice;
}

const SUPPLIED_KINDS = [ChargeKind.COMPUTE, ChargeKind.VOLUME];

const BILLED_LINES_SQL = `COALESCE(SUM(${EFFECTIVE_BILLING_LINE_AMOUNT_SQL} + ${EFFECTIVE_BILLING_LINE_TAX_SQL}), 0)::text AS "priceMicroUsd",
	COALESCE(SUM(${EFFECTIVE_BILLING_LINE_SUPPLY_SQL}), 0)::text AS "supplyCostMicroUsd",
	COALESCE(bool_or(line."evidenceStatus" = ?), false) AS reconciling`;

export async function unsettledChargedMicroUsd(
	manager: EntityManager,
	paymentChannelId: string
): Promise<bigint> {
	const [row] = await manager.execute<{ charged: string }[]>(
		`SELECT COALESCE(SUM("priceMicroUsd"), 0)::text AS charged
		 FROM payment_channel_charge
		 WHERE "paymentChannelId" = ? AND "settledAt" IS NULL`,
		[paymentChannelId]
	);
	return BigInt(row.charged);
}

export async function meteredCharges(
	manager: EntityManager,
	channel: Pick<PaymentChannel, 'id' | 'customerOrganizationId'>,
	observedAt: Date
): Promise<MeteredCharge[]> {
	const paymentChannelId = channel.id;
	const charges = await manager.find(
		PaymentChannelCharge,
		{ paymentChannelId, kind: { $in: SUPPLIED_KINDS }, settledAt: null },
		{ orderBy: { startedAt: 'asc', id: 'asc' } }
	);
	if (charges.length === 0) return [];
	const billed = new Map(
		(await billedCharges(manager, paymentChannelId)).map((row) => [row.id, row])
	);
	const accrued = await workloadAccruals(manager, charges, observedAt);
	const volumeCharges = Map.groupBy(
		await openVolumeCharges(
			manager,
			charges.flatMap(({ id, kind }) => (kind === ChargeKind.VOLUME ? id : [])),
			observedAt
		),
		({ paymentChannelChargeId }) => paymentChannelChargeId
	);
	const taxRate = await consumptionTaxRate(
		manager,
		channel.customerOrganizationId,
		observedAt
	);
	const metered: MeteredCharge[] = [];
	for (const charge of charges) {
		const lines = billed.get(charge.id);
		if (!lines) {
			throw new Error(`Payment channel charge ${charge.id} pays for nothing`);
		}
		const accruals =
			charge.kind === ChargeKind.COMPUTE
				? accrued
						.filter(
							({ placementPriceId }) =>
								placementPriceId === charge.placementPriceId
						)
						.map(({ price }) => price)
				: (volumeCharges.get(charge.id) ?? []).map(({ price }) => price);
		metered.push({
			charge,
			placementId: lines.placementId,
			priceMicroUsd: withConsumptionTax(
				MicroUsd.sum(accruals.map(({ priceMicroUsd }) => priceMicroUsd)),
				taxRate
			).add(MicroUsd.parse(lines.priceMicroUsd)),
			supplyCostMicroUsd: MicroUsd.sum(
				accruals.map(({ supplyCostMicroUsd }) => supplyCostMicroUsd)
			).add(MicroUsd.parse(lines.supplyCostMicroUsd)),
			reconciling: lines.reconciling,
		});
	}
	return metered;
}

function billedCharges(
	manager: EntityManager,
	paymentChannelId: string
): Promise<BilledCharge[]> {
	return manager.execute<BilledCharge[]>(
		`SELECT charge.id, price."placementId", ${BILLED_LINES_SQL}
		 FROM payment_channel_charge charge
		 JOIN placement_price price ON price.id = charge."placementPriceId"
		 LEFT JOIN billing_line_item line
			ON line."placementId" = price."placementId" AND line."placementPriceId" = price.id
		 WHERE charge."paymentChannelId" = ? AND charge.kind = ? AND charge."settledAt" IS NULL
		 GROUP BY charge.id, price."placementId"
		 UNION ALL
		 SELECT charge.id, NULL, ${BILLED_LINES_SQL}
		 FROM payment_channel_charge charge
		 LEFT JOIN volume_usage_period period
			ON period."paymentChannelChargeId" = charge.id
		 LEFT JOIN billing_line_item line
			ON line."sourceType" = ? AND line."sourceId" = period.id
		 WHERE charge."paymentChannelId" = ? AND charge.kind = ? AND charge."settledAt" IS NULL
		 GROUP BY charge.id`,
		[
			BillingEvidenceStatus.PENDING,
			paymentChannelId,
			ChargeKind.COMPUTE,
			BillingEvidenceStatus.PENDING,
			BillingLineSourceType.VOLUME_USAGE_PERIOD,
			paymentChannelId,
			ChargeKind.VOLUME,
		]
	);
}

async function workloadAccruals(
	manager: EntityManager,
	charges: readonly PaymentChannelCharge[],
	observedAt: Date
): Promise<Accrual[]> {
	const placementPriceIds = charges.flatMap(
		({ placementPriceId }) => placementPriceId ?? []
	);
	if (placementPriceIds.length === 0) return [];
	const periods = await manager.find(
		WorkloadUsagePeriod,
		{
			workloadId: {
				$in: charges.flatMap(({ workloadId }) => workloadId ?? []),
			},
			placementPriceId: { $in: placementPriceIds },
			endAt: null,
		},
		{
			fields: [
				'workloadId',
				'placementId',
				'placementPriceId',
				'assignmentGeneration',
				'mode',
				'startAt',
				'cpu',
				'mem',
				'disk',
				'gpu',
			],
		}
	);
	const prices = await pricedPlacements(manager, placementPriceIds);
	const failed = await earlyFailedPeriods(manager, periods);
	const accruals: Accrual[] = [];
	for (const period of periods) {
		const terms = prices.get(period.placementPriceId);
		if (!terms) {
			throw new Error(`Placement price ${period.placementPriceId} is missing`);
		}
		if (failed.has(period)) continue;
		accruals.push({
			placementPriceId: period.placementPriceId,
			price: usagePeriodCharge(terms, period, observedAt),
		});
	}
	return accruals;
}
