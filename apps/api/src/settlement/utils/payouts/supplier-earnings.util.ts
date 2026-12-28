/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HostEarnings } from '@snapflow/contracts/payouts';
import type { SupplierAccount } from '../../entities/payouts/supplier-account.entity';
import { chainTimestamp } from '../escrow/escrow-event-record.util';

const NO_UNLOCK = 0n;

export type SupplierEarningsData = Pick<
	SupplierAccount,
	| 'lockedMicroUsd'
	| 'availableMicroUsd'
	| 'nextUnlockAt'
	| 'postedTotalMicroUsd'
	| 'withdrawnTotalMicroUsd'
>;

export function supplierEarningsData(
	earnings: HostEarnings
): SupplierEarningsData {
	return {
		lockedMicroUsd: earnings.locked.toString(),
		availableMicroUsd: earnings.available.toString(),
		nextUnlockAt:
			earnings.nextUnlockAt === NO_UNLOCK
				? null
				: chainTimestamp(earnings.nextUnlockAt),
		postedTotalMicroUsd: earnings.postedTotal.toString(),
		withdrawnTotalMicroUsd: earnings.withdrawnTotal.toString(),
	};
}
