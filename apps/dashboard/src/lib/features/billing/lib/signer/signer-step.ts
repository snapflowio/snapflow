/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type EscrowSignerGrant,
	EscrowSignerStatus,
	type VoucherDelegation,
} from '@snapflow/api-client';
import { AUTOMATIC_PAYMENTS_EXPIRY_WARNING_DAYS } from '@snapflow/schemas/billing/constants/funding-dialog.constants';
import { SECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { dateUnixSeconds } from '../escrow/escrow-terms.ts';

const EXPIRY_WARNING_SECONDS = BigInt(
	AUTOMATIC_PAYMENTS_EXPIRY_WARNING_DAYS * SECONDS_PER_DAY
);

export const SignerStep = {
	Authorize: 'authorize',
	Extend: 'extend',
	Stopping: 'stopping',
} as const;

export type SignerStep = (typeof SignerStep)[keyof typeof SignerStep];

export function signerStep(grant: EscrowSignerGrant | null): SignerStep {
	switch (grant?.status) {
		case EscrowSignerStatus.Active:
			return SignerStep.Extend;
		case EscrowSignerStatus.Thawing:
			return SignerStep.Stopping;
		default:
			return SignerStep.Authorize;
	}
}

export function signerExpiresSoon(
	grant: Pick<EscrowSignerGrant, 'expiresAt'>,
	chainNowSeconds: VoucherDelegation['chainNowSeconds']
): boolean {
	return (
		dateUnixSeconds(grant.expiresAt) - BigInt(chainNowSeconds) <
		EXPIRY_WARNING_SECONDS
	);
}
