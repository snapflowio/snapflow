/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EarningsAllocation } from '../entities/earnings/earnings-allocation.entity';
import type { EarningsPostingItem } from '../entities/earnings/earnings-posting-item.entity';
import type { HostOffset } from '../entities/earnings/host-offset.entity';

export interface PlannedOffset {
	readonly hostOffsetId: HostOffset['id'];
	readonly amountMicroUsd: HostOffset['remainingMicroUsd'];
}

export type PlannedAllocation = Pick<
	EarningsAllocation,
	'chargeId' | 'amountMicroUsd'
>;

export type PlannedPostingItem = Pick<
	EarningsPostingItem,
	'hostAddress' | 'hostOrganizationId' | 'machineId' | 'amountMicroUsd'
> & {
	readonly allocations: readonly PlannedAllocation[];
	readonly offsets: readonly PlannedOffset[];
};
