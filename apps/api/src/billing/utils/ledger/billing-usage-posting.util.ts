/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MicroUsd } from '../../../common/values/micro-usd.value';
import type { LinePrice } from '../../../marketplace/types/pricing.types';
import {
	BillingLedgerAccountCode,
	BillingLedgerDescriptionCode,
	BillingLedgerSourceType,
} from '../../constants/billing.constants';
import type { BillingLineItem } from '../../entities/billing-line-item.entity';
import type { BillingLedgerPosting } from '../../services/ledger/billing-ledger.service';
import {
	platformAccount,
	receivableUncollectedAccount,
	supplierAccruedAccount,
} from './billing-ledger-accounts.util';
import { LedgerPostingBuilder } from './ledger-posting-builder.util';

export type PostedBillingLine = Pick<
	BillingLineItem,
	| 'id'
	| 'customerOrganizationId'
	| 'hostOrganizationId'
	| 'periodEnd'
	| 'workloadId'
	| 'placementId'
	| 'machineId'
>;

export function usagePosting(
	line: PostedBillingLine,
	charged: LinePrice,
	taxMicroUsd: MicroUsd
): BillingLedgerPosting {
	if (!charged.priceMicroUsd.isPositive()) {
		throw new Error(`Billing line ${line.id} has nothing to post`);
	}
	if (!line.hostOrganizationId) {
		throw new Error(`Billing line ${line.id} has no host`);
	}
	if (charged.supplyCostMicroUsd.greaterThan(charged.priceMicroUsd)) {
		throw new Error(`Billing line ${line.id} costs more than its price`);
	}
	const posting = LedgerPostingBuilder.for({
		sourceType: BillingLedgerSourceType.LINE_USAGE,
		descriptionCode: BillingLedgerDescriptionCode.USAGE_CHARGED,
		sourceReference: line.id,
		effectiveAt: line.periodEnd,
		metadata: {
			...(line.workloadId !== null && {
				workloadId: line.workloadId,
				placementId: line.placementId,
			}),
			machineId: line.machineId,
		},
	})
		.debit(
			receivableUncollectedAccount(line.customerOrganizationId),
			charged.priceMicroUsd.add(taxMicroUsd)
		)
		.credit(
			platformAccount(BillingLedgerAccountCode.REVENUE),
			charged.priceMicroUsd
		)
		.creditIfPositive(
			platformAccount(BillingLedgerAccountCode.CONSUMPTION_TAX_PAYABLE),
			taxMicroUsd
		);
	if (!charged.supplyCostMicroUsd.isPositive()) return posting.build();
	return posting
		.debit(
			platformAccount(BillingLedgerAccountCode.SUPPLIER_COST),
			charged.supplyCostMicroUsd
		)
		.credit(
			supplierAccruedAccount(line.hostOrganizationId),
			charged.supplyCostMicroUsd
		)
		.build();
}
