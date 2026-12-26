/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { VoucherLimit } from '../../settlement/enums/vouchers/voucher-limit.enum';
import type {
	FundingNoticeKind,
	RunwayWarning,
} from '../constants/funding.constants';

export type FundingNotice =
	| {
			kind: typeof FundingNoticeKind.RUNWAY_WARNING;
			warning: RunwayWarning;
			runwaySeconds: string;
			burnMicroUsdPerHour: string;
	  }
	| {
			kind: typeof FundingNoticeKind.COMPUTE_STOPPED;
			disksReleaseAt?: string;
			storedDataDeleteAt?: string;
			storageMicroUsdPerHour?: string;
	  }
	| {
			kind: typeof FundingNoticeKind.DISK_RELEASE_SCHEDULED;
			disksReleaseAt: string;
	  }
	| {
			kind: typeof FundingNoticeKind.STORED_DATA_DELETION_SCHEDULED;
			storedDataDeleteAt: string;
			storageMicroUsdPerHour: string;
			storageOwedMicroUsd: string;
	  }
	| {
			kind: typeof FundingNoticeKind.AUTO_TOP_UP_FAILED;
			amountMicroUsd: string;
			reason: string;
	  }
	| {
			kind:
				| typeof FundingNoticeKind.SIGNER_EXPIRING
				| typeof FundingNoticeKind.SIGNER_EXPIRED;
			expiresAt: string;
	  }
	| {
			kind: typeof FundingNoticeKind.SIGNER_REVOKED;
	  }
	| {
			kind:
				| typeof FundingNoticeKind.SPEND_LIMIT_WARNING
				| typeof FundingNoticeKind.SPEND_LIMIT_REACHED;
			monthSpendMicroUsd: string;
			monthlyLimitMicroUsd: string;
			pausesRentals: boolean;
	  }
	| {
			kind: typeof FundingNoticeKind.SANDBOX_PAUSED_FOR_PAYMENT;
			sandboxId: string;
			sandboxName: string;
			reason: VoucherLimit | null;
	  }
	| {
			kind: typeof FundingNoticeKind.ACCOUNT_SUSPENDED;
			reason: string;
	  }
	| {
			kind: typeof FundingNoticeKind.SERVICE_REFUSED;
			reason: string;
	  }
	| {
			kind: typeof FundingNoticeKind.REFUND_PAID;
			amountMicroUsd: string;
			recipientAddress: string | null;
			transactionHash: string | null;
	  }
	| {
			kind: typeof FundingNoticeKind.SANCTIONS_REVIEW_PENDING;
			reviewDueAt: string;
	  }
	| {
			kind: typeof FundingNoticeKind.SANCTIONS_CASE_CLEARED;
	  }
	| {
			kind: typeof FundingNoticeKind.VAT_NUMBER_REJECTED;
			country: string;
	  };

export class FundingNoticeEvent {
	constructor(
		readonly organizationId: string,
		readonly noticeId: string,
		readonly notice: FundingNotice,
		readonly observedAt: Date
	) {}
}
