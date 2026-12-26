/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PUBLIC_PRICING } from '@snapflow/schemas/billing/constants/public-pricing.constants';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';

export const ESCROW_HOLDS_NOTE = `If Snapflow suspects fraud it can suspend charges and withdrawals once for a fixed ${PUBLIC_PRICING.FRAUD_SUSPENSION_DAYS} days. The suspension ends on its own and your balance stays yours.`;

export function unixSecondsDate(seconds: string | bigint): Date {
	return new Date(Number(BigInt(seconds)) * MILLISECONDS_PER_SECOND);
}

export function dateUnixSeconds(value: string | number): bigint {
	return BigInt(
		Math.floor(new Date(value).getTime() / MILLISECONDS_PER_SECOND)
	);
}
