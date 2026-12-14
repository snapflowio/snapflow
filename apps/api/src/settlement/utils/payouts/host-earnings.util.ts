/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HostEarnings } from '@snapflow/contracts/escrow';
import { chainTimestamp } from '../escrow/escrow-event-record.util';

export interface HostEarningsState {
	availableMicroUsd: bigint;
	lockedMicroUsd: bigint;
	nextUnlockAt: Date | null;
}

export function hostEarningsState([
	available,
	locked,
	nextUnlockAt,
]: HostEarnings): HostEarningsState {
	return {
		availableMicroUsd: available,
		lockedMicroUsd: locked,
		nextUnlockAt: nextUnlockAt === 0n ? null : chainTimestamp(nextUnlockAt),
	};
}
