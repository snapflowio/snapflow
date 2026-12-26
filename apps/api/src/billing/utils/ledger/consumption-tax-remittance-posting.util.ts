/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MicroUsd } from '../../../common/values/micro-usd.value';
import {
	BillingLedgerAccountCode,
	BillingLedgerDescriptionCode,
	BillingLedgerSourceType,
} from '../../constants/billing.constants';
import type { ConsumptionTaxRemittance } from '../../entities/consumption-tax-remittance.entity';
import type { BillingLedgerPosting } from '../../services/ledger/billing-ledger.service';
import { platformAccount } from './billing-ledger-accounts.util';
import { LedgerPostingBuilder } from './ledger-posting-builder.util';

type PostedRemittance = Pick<
	ConsumptionTaxRemittance,
	| 'id'
	| 'quarter'
	| 'amountMicroUsd'
	| 'paymentReference'
	| 'reversesRemittanceId'
	| 'createdAt'
>;

export function consumptionTaxRemittancePosting(
	remittance: PostedRemittance
): BillingLedgerPosting {
	const amount = MicroUsd.parse(remittance.amountMicroUsd);
	const liability = platformAccount(
		BillingLedgerAccountCode.CONSUMPTION_TAX_PAYABLE
	);
	const treasury = platformAccount(BillingLedgerAccountCode.TREASURY_WALLET);
	const reversal = remittance.reversesRemittanceId !== null;
	return LedgerPostingBuilder.for({
		sourceType: BillingLedgerSourceType.CONSUMPTION_TAX_REMITTANCE,
		descriptionCode: reversal
			? BillingLedgerDescriptionCode.CONSUMPTION_TAX_REMITTANCE_REVERSED
			: BillingLedgerDescriptionCode.CONSUMPTION_TAX_REMITTED,
		sourceReference: remittance.id,
		effectiveAt: remittance.createdAt,
		metadata: {
			quarter: remittance.quarter,
			paymentReference: remittance.paymentReference,
			...(reversal
				? { reversesRemittanceId: remittance.reversesRemittanceId }
				: {}),
		},
	})
		.debit(reversal ? treasury : liability, amount)
		.credit(reversal ? liability : treasury, amount)
		.build();
}
