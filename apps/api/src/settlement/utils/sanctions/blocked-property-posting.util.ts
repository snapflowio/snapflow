/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Hash } from 'viem';
import {
	BillingLedgerAccountCode,
	BillingLedgerDescriptionCode,
	BillingLedgerSourceType,
} from '../../../billing/constants/billing.constants';
import type { BillingLedgerPosting } from '../../../billing/services/ledger/billing-ledger.service';
import { platformAccount } from '../../../billing/utils/ledger/billing-ledger-accounts.util';
import { LedgerPostingBuilder } from '../../../billing/utils/ledger/ledger-posting-builder.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import type { BlockedPropertyBatch } from '../../entities/sanctions/blocked-property-batch.entity';
import { BlockedPropertyBatchKind } from '../../enums/sanctions/blocked-property-batch-kind.enum';
import { batchAmounts, blockedTotal } from './blocked-property.util';

type PostedBatch = Pick<
	BlockedPropertyBatch,
	'id' | 'caseId' | 'kind' | 'earningsMicroUsd' | 'unpostedMicroUsd'
>;

interface BatchExecution {
	readonly executedAt: Date;
	readonly transactionHash: Hash;
	readonly blockNumber: number;
}

const BLOCKED_PROPERTY_WALLET = platformAccount(
	BillingLedgerAccountCode.BLOCKED_PROPERTY_WALLET
);

export function blockedPropertyBatchPosting(
	batch: PostedBatch,
	{ executedAt, transactionHash, blockNumber }: BatchExecution
): BillingLedgerPosting {
	const amounts = batchAmounts(batch);
	const total = MicroUsd.of(blockedTotal(amounts));
	const source = {
		sourceReference: batch.id,
		effectiveAt: executedAt,
		metadata: { sanctionsCaseId: batch.caseId, transactionHash, blockNumber },
	};
	if (batch.kind === BlockedPropertyBatchKind.TRANSFER) {
		return LedgerPostingBuilder.for({
			...source,
			sourceType: BillingLedgerSourceType.BLOCKED_PROPERTY,
			descriptionCode: BillingLedgerDescriptionCode.PROPERTY_BLOCKED,
		})
			.debit(BLOCKED_PROPERTY_WALLET, total)
			.credit(platformAccount(BillingLedgerAccountCode.TREASURY_WALLET), total)
			.build();
	}
	return LedgerPostingBuilder.for({
		...source,
		sourceType: BillingLedgerSourceType.BLOCKED_PROPERTY_RELEASE,
		descriptionCode: BillingLedgerDescriptionCode.BLOCKED_PROPERTY_RELEASED,
	})
		.debitIfPositive(
			platformAccount(BillingLedgerAccountCode.BLOCKED_PROPERTY_PAYABLE),
			MicroUsd.of(amounts.earnings)
		)
		.debitIfPositive(
			platformAccount(BillingLedgerAccountCode.PAYOUTS_POOL),
			MicroUsd.of(amounts.unposted)
		)
		.credit(BLOCKED_PROPERTY_WALLET, total)
		.build();
}
