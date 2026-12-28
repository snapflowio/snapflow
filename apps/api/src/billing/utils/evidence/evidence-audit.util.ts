/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { canonicalJson } from '../../../common/utils/canonical-json.util';
import { priceUsage } from '../../../marketplace/utils/pricing/pricing.util';
import { parseQuantityColumns } from '../../../usage/utils/usage-quantities.util';
import { BillingAuditFailure } from '../../constants/billing-audit.constants';
import type { BillingLineItem } from '../../entities/billing-line-item.entity';
import { BillingEvidenceAuditError } from '../../exceptions/billing-evidence-audit.exception';
import type { BillingEvidenceBundlePayload } from '../../schemas/billing-evidence-bundle.schema';
import type { BillingLinePricing } from '../../types/billing-line.types';

export function assertEvidence(
	condition: boolean,
	failure: BillingAuditFailure,
	detail: string
): asserts condition {
	if (!condition) throw new BillingEvidenceAuditError(failure, detail);
}

export function auditLinePrice(
	line: BillingLineItem,
	source: BillingEvidenceBundlePayload['source'],
	{ terms }: BillingLinePricing
): void {
	const price = priceUsage(terms, parseQuantityColumns(source.quantities));
	assertEvidence(
		price.priceMicroUsd.toString() === source.priceMicroUsd &&
			price.supplyCostMicroUsd.toString() === source.supplyCostMicroUsd &&
			canonicalJson(line.quantities) === canonicalJson(source.quantities) &&
			line.amountMicroUsd === source.priceMicroUsd &&
			line.supplyCostMicroUsd === source.supplyCostMicroUsd,
		BillingAuditFailure.PRICE_MISMATCH,
		'line price differs'
	);
}
