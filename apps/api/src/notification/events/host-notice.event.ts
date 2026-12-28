/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MachineCheck } from '../../machine/constants/machine-check.constants';
import type { EarningsReductionReason } from '../../settlement/enums/earnings/earnings-reduction-reason.enum';
import type { TaxFormNoticeReason } from '../../tax/enums/tax-form-notice-reason.enum';
import type { HostNoticeKind } from '../constants/notice.constants';

export type HostNotice =
	| {
			kind: typeof HostNoticeKind.PAYOUT_SENT;
			payoutAddress: string;
			amountMicroUsd: string;
			transactionHash: string;
	  }
	| {
			kind: typeof HostNoticeKind.PAYOUT_WALLET_MISSING;
	  }
	| {
			kind: typeof HostNoticeKind.PAYOUT_WALLET_CHANGED;
			payoutAddress: string;
	  }
	| {
			kind: typeof HostNoticeKind.PAYOUT_CHANGE_SCHEDULED;
			machineId: string;
			machineName: string;
			payoutAddress: string;
			effectiveAt: string;
			approved: boolean;
	  }
	| {
			kind: typeof HostNoticeKind.PAYOUT_CHANGE_CANCELLED;
			machineId: string;
			machineName: string;
			payoutAddress: string;
	  }
	| {
			kind: typeof HostNoticeKind.PAYOUTS_HELD_TAX_FORM;
			reason: TaxFormNoticeReason;
			thresholdMicroUsd: string | null;
	  }
	| {
			kind: typeof HostNoticeKind.TAX_RECIPIENT_COPY_AVAILABLE;
			year: number;
	  }
	| {
			kind: typeof HostNoticeKind.EARNINGS_REDUCED;
			lockedMicroUsd: string;
			offsetMicroUsd: string;
			reason: EarningsReductionReason;
	  }
	| {
			kind: typeof HostNoticeKind.HOST_EARNINGS_BLOCKED;
			reason: string;
	  }
	| {
			kind: typeof HostNoticeKind.MACHINE_OFFLINE;
			machineId: string;
			machineName: string;
	  }
	| {
			kind: typeof HostNoticeKind.MACHINE_FAILED;
			machineId: string;
			machineName: string;
			reason: string | null;
	  }
	| {
			kind: typeof HostNoticeKind.MACHINE_IDLE;
			machineId: string;
			machineName: string;
			utilizationBasisPoints: number;
			rateUnit: string;
			currentRateMicroUsd: string;
			marketMedianRateMicroUsd: string | null;
	  }
	| {
			kind: typeof HostNoticeKind.MACHINE_REGION_BLOCKED;
			machineId: string;
			machineName: string;
	  }
	| {
			kind: typeof HostNoticeKind.MACHINE_CHECK_FAILED;
			machineId: string;
			machineName: string;
			check: MachineCheck;
			failures: string[];
	  };

export class HostNoticeEvent {
	constructor(
		readonly organizationId: string,
		readonly noticeId: string,
		readonly notice: HostNotice,
		readonly observedAt: Date
	) {}
}
