/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { canonicalJsonDigest } from '../../../common/utils/canonical-json.util';
import type { BillingLineItem } from '../../entities/billing-line-item.entity';

export type BillingLineContentSource = Omit<
	BillingLineItem,
	| 'id'
	| 'contentDigest'
	| 'evidenceStatus'
	| 'reconciliationReason'
	| 'reconciledAt'
	| 'createdAt'
	| 'computedRevision'
	| 'taxCountry'
	| 'taxRateBasisPoints'
	| 'customerType'
	| 'customerCountry'
>;

function billingLineContent(source: BillingLineContentSource) {
	return {
		sourceType: source.sourceType,
		sourceId: source.sourceId,
		customerOrganizationId: source.customerOrganizationId,
		beneficiaryKind: source.beneficiaryKind,
		beneficiaryReference: source.beneficiaryReference,
		hostOrganizationId: source.hostOrganizationId,
		workloadId: source.workloadId,
		placementId: source.placementId,
		machineId: source.machineId,
		assignmentGeneration: source.assignmentGeneration,
		resourceSku: source.resourceSku,
		periodStart: source.periodStart.toISOString(),
		periodEnd: source.periodEnd.toISOString(),
		consumedQuantities: source.consumedQuantities,
		placementPriceId: source.placementPriceId,
		quantities: source.quantities,
		amountMicroUsd: source.amountMicroUsd,
		supplyCostMicroUsd: source.supplyCostMicroUsd,
	};
}

export function billingLineContentDigest(
	source: BillingLineContentSource
): string {
	return canonicalJsonDigest(billingLineContent(source));
}
