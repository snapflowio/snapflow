/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { Address, Hash } from 'viem';
import { FundingNoticeKind } from '../../../billing/constants/funding.constants';
import { FundingNoticeEvent } from '../../../billing/events/funding-notice.event';
import { BillingLedgerService } from '../../../billing/services/ledger/billing-ledger.service';
import {
	enqueueFundingNotice,
	noticeKey,
} from '../../../notification/utils/notice-outbox.util';
import type { CustomerRefund } from '../../entities/refunds/customer-refund.entity';
import { CustomerRefundStatus } from '../../enums/refunds/customer-refund-status.enum';
import { customerRefundPosting } from '../../utils/ledger/settlement-posting.util';

export type RefundPayment =
	| { transactionHash: Hash; recipientAddress: Address }
	| { transactionHash: null; recipientAddress: null };

export const CREDITED_TO_BALANCE: RefundPayment = {
	transactionHash: null,
	recipientAddress: null,
};

@Injectable()
export class RefundPaidService {
	constructor(private readonly ledger: BillingLedgerService) {}

	async record(
		manager: EntityManager,
		refund: CustomerRefund,
		payment: RefundPayment,
		now: Date
	): Promise<void> {
		refund.status = CustomerRefundStatus.PAID;
		refund.treasuryTxHash = payment.transactionHash;
		refund.paidAt = now;
		await manager.flush();
		const posting = customerRefundPosting(refund, now);
		if (posting) await this.ledger.post(manager, posting);
		const kind = FundingNoticeKind.REFUND_PAID;
		await enqueueFundingNotice(
			manager,
			new FundingNoticeEvent(
				refund.customerOrganizationId,
				noticeKey(kind, refund.id),
				{ kind, amountMicroUsd: refund.amountMicroUsd, ...payment },
				now
			)
		);
	}
}
