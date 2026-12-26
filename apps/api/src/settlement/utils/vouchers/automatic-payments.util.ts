/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MicroUsd } from '../../../common/values/micro-usd.value';
import { VoucherLimit } from '../../enums/vouchers/voucher-limit.enum';
import type { AutomaticPaymentsGap } from '../../types/automatic-payments.types';

const TURN_ON = 'Turn on automatic payments on the Billing page.';
const RAISE_LIMIT = 'Raise the limit on the Billing page.';
const CONTACT_SUPPORT = 'Contact support.';

function hourly(microUsd: bigint): string {
	return `$${MicroUsd.of(microUsd).toUsd()} an hour`;
}

export function automaticPaymentsMessage(gap: AutomaticPaymentsGap): string {
	switch (gap.limit) {
		case VoucherLimit.SIGNER_MISSING:
			return `Automatic payments are off for this organization, so services and sandboxes cannot start or be paid for automatically. ${TURN_ON}`;
		case VoucherLimit.SIGNER_REVOKED:
			return `The automatic payment key of this organization was revoked, so services and sandboxes cannot start or be paid for automatically. ${TURN_ON}`;
		case VoucherLimit.SIGNER_THAWING:
			return 'Automatic payments are being turned off for this organization, so services and sandboxes cannot start or be paid for automatically. Once they are off, you can turn them on again on the Billing page.';
		case VoucherLimit.SIGNER_EXPIRED:
			return `Automatic payments for this organization expired${gap.expiresAt ? ` on ${gap.expiresAt.toISOString()}` : ''}. ${TURN_ON}`;
		case VoucherLimit.ACCOUNT_SUSPENDED:
			return `Payments from the team wallet are suspended for now, so services and sandboxes cannot start or be paid for automatically. ${CONTACT_SUPPORT}`;
		case VoucherLimit.DEPOSITS_DENIED:
			return `The team wallet can no longer be used to pay for workloads. ${CONTACT_SUPPORT}`;
		case VoucherLimit.SANCTIONS_CASE:
			return `Payments for this organization are paused while a compliance review is open. ${CONTACT_SUPPORT}`;
		case VoucherLimit.SIGNER_CAP:
			return `The automatic payment limit${gap.hourlyCapMicroUsd === null ? '' : ` of ${hourly(gap.hourlyCapMicroUsd)}`} is below what the running workloads cost (${hourly(gap.hourlySpendMicroUsd)}). ${RAISE_LIMIT}`;
		case VoucherLimit.SIGNER_BUDGET:
			return `The automatic payment key spent its total limit${gap.spendCapMicroUsd === null ? '' : ` of $${MicroUsd.of(gap.spendCapMicroUsd).toUsd()}`}. ${RAISE_LIMIT}`;
	}
}
