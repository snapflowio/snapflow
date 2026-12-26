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
} from '@snapflow/api-client';
import { formatDate } from '#lib/utils/format.ts';
import { formatHourlyPrice } from '#lib/utils/usd.ts';
import { PAYMENT_OFF, type PaymentStatus } from '../funding/payment-status.ts';

function hourlyLimitLabel({
	hourlyCap,
	pendingHourlyCap,
	pendingEffectiveAt,
}: EscrowSignerGrant): string {
	const current = `Up to ${formatHourlyPrice(hourlyCap)}`;
	return pendingHourlyCap && pendingEffectiveAt
		? `${current}, ${formatHourlyPrice(pendingHourlyCap)} from ${formatDate(pendingEffectiveAt)}`
		: current;
}

export function signerStatus(grant: EscrowSignerGrant | null): PaymentStatus {
	if (!grant) return PAYMENT_OFF;
	switch (grant.status) {
		case EscrowSignerStatus.Active:
			return {
				label: hourlyLimitLabel(grant),
				shape: 'check',
				tone: 'success',
			};
		case EscrowSignerStatus.Thawing:
			return { label: 'Stopping', shape: 'paused', tone: 'warning' };
		case EscrowSignerStatus.Revocable:
			return { label: 'Stopped', shape: 'paused', tone: 'warning' };
		case EscrowSignerStatus.Revoked:
			return { label: 'Off · key revoked', shape: 'empty', tone: 'neutral' };
		case EscrowSignerStatus.Expired:
			return { label: 'Expired', shape: 'cross', tone: 'error' };
	}
}
