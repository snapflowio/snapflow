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
import { BillingProfile } from '../../../billing/entities/billing-profile.entity';
import { consumptionTaxOf } from '../../../billing/utils/billing-profile/consumption-tax.util';
import { taxInGrossMicroUsd } from '../../../billing/utils/billing-profile/refund-consumption-tax.util';
import {
	EFFECTIVE_BILLING_LINE_AMOUNT_SQL,
	EFFECTIVE_BILLING_LINE_TAX_SQL,
} from '../../../billing/utils/line-item/billing-line-query.util';
import { ChargeKind } from '../../enums/channels/charge-kind.enum';

interface UnbilledCollectionRow {
	organizationId: string;
	grossMicroUsd: string;
}

const LINE_GROSS_SQL = `COALESCE(SUM(${EFFECTIVE_BILLING_LINE_AMOUNT_SQL} + ${EFFECTIVE_BILLING_LINE_TAX_SQL}), 0)`;

const COLLECTED_BEFORE_BILLING_SQL = `SELECT channel."customerOrganizationId" AS "organizationId",
		SUM(GREATEST(charge."collectedMicroUsd" - (
			SELECT ${LINE_GROSS_SQL}
			FROM placement_price price
			JOIN billing_line_item line
				ON line."placementId" = price."placementId" AND line."placementPriceId" = price.id
			WHERE price.id = charge."placementPriceId" AND line."evidenceStatus" = ?
		) - (
			SELECT ${LINE_GROSS_SQL}
			FROM volume_usage_period period
			JOIN billing_line_item line
				ON line."sourceType" = ? AND line."sourceId" = period.id
			WHERE period."paymentChannelChargeId" = charge.id AND line."evidenceStatus" = ?
		), 0))::text AS "grossMicroUsd"
	FROM payment_channel_charge charge
	JOIN payment_channel channel ON channel.id = charge."paymentChannelId"
	WHERE charge."settledAt" IS NULL AND charge.kind IN (?)
	  AND charge."collectedMicroUsd" > 0
	GROUP BY channel."customerOrganizationId"`;

export async function unbilledConsumptionTaxMicroUsd(
	manager: EntityManager,
	now: Date
): Promise<bigint> {
	const collected = await manager.execute<UnbilledCollectionRow[]>(
		COLLECTED_BEFORE_BILLING_SQL,
		[
			BillingEvidenceStatus.CORROBORATED,
			BillingLineSourceType.VOLUME_USAGE_PERIOD,
			BillingEvidenceStatus.CORROBORATED,
			[ChargeKind.COMPUTE, ChargeKind.VOLUME],
		]
	);
	if (collected.length === 0) return 0n;
	const profiles = await manager.find(BillingProfile, {
		organizationId: { $in: collected.map((row) => row.organizationId) },
	});
	const rates = new Map(
		profiles.map((profile) => [
			profile.organizationId,
			consumptionTaxOf(profile, now)?.rateBasisPoints ?? 0,
		])
	);
	return collected.reduce(
		(total, { organizationId, grossMicroUsd }) =>
			total +
			taxInGrossMicroUsd(BigInt(grossMicroUsd), rates.get(organizationId) ?? 0),
		0n
	);
}
