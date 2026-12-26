/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { ChargeKind } from '../../settlement/enums/channels/charge-kind.enum';
import { BillingLineSourceType } from '../constants/billing.constants';
import type { ChargeTaxComposition } from '../types/consumption-tax.types';
import {
	EFFECTIVE_BILLING_LINE_AMOUNT_SQL,
	EFFECTIVE_BILLING_LINE_TAX_SQL,
	STORAGE_CHARGE_TAX_SQL,
} from '../utils/line-item/billing-line-query.util';

const BILLED_LINE_SQL = `SELECT billed.id AS "chargeId", line."taxCountry"::text AS country,
		line."taxRateBasisPoints" AS "rateBasisPoints",
		${EFFECTIVE_BILLING_LINE_AMOUNT_SQL} + ${EFFECTIVE_BILLING_LINE_TAX_SQL} AS gross
	FROM payment_channel_charge billed`;

const CHARGE_TAX_COMPOSITION_SQL = `SELECT composition."chargeId", composition.country,
		composition."rateBasisPoints", SUM(composition.gross)::text AS gross
	FROM (
		${BILLED_LINE_SQL}
		JOIN placement_price price ON price.id = billed."placementPriceId"
		JOIN billing_line_item line
			ON line."placementId" = price."placementId" AND line."placementPriceId" = price.id
		WHERE billed.id IN (?) AND billed.kind = ?
		UNION ALL
		${BILLED_LINE_SQL}
		JOIN volume_usage_period period ON period."paymentChannelChargeId" = billed.id
		JOIN billing_line_item line
			ON line."sourceType" = ? AND line."sourceId" = period.id
		WHERE billed.id IN (?) AND billed.kind = ?
		UNION ALL
		SELECT billed.id, charge."taxCountry"::text, charge."taxRateBasisPoints",
			charge."amountMicroUsd" + ${STORAGE_CHARGE_TAX_SQL}
		FROM payment_channel_charge billed
		JOIN payment_channel channel ON channel.id = billed."paymentChannelId"
		JOIN storage_charge charge
			ON charge."organizationId" = channel."customerOrganizationId"
		WHERE billed.id IN (?) AND billed.kind = ? AND charge."amountMicroUsd" > 0
	) composition
	GROUP BY composition."chargeId", composition.country, composition."rateBasisPoints"
	HAVING SUM(composition.gross) > 0`;

export async function chargeTaxCompositions(
	manager: EntityManager,
	chargeIds: readonly string[]
): Promise<ChargeTaxComposition[]> {
	if (chargeIds.length === 0) return [];
	const rows = await manager.execute<
		{
			chargeId: string;
			country: string | null;
			rateBasisPoints: number | null;
			gross: string;
		}[]
	>(CHARGE_TAX_COMPOSITION_SQL, [
		chargeIds,
		ChargeKind.COMPUTE,
		BillingLineSourceType.VOLUME_USAGE_PERIOD,
		chargeIds,
		ChargeKind.VOLUME,
		chargeIds,
		ChargeKind.STORAGE,
	]);
	return rows.map((row) => ({
		chargeId: row.chargeId,
		country: row.country,
		rateBasisPoints: row.rateBasisPoints,
		grossMicroUsd: BigInt(row.gross),
	}));
}
