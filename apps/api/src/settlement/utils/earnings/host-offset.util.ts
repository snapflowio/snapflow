/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { addDays } from '../../../common/utils/time.util';
import {
	HOST_OFFSET_WINDOW_DAYS,
	OFFSETLESS_REDUCTION_REASONS,
} from '../../constants/earnings.constants';
import type { EarningsReduction } from '../../entities/earnings/earnings-reduction.entity';
import { HostOffset } from '../../entities/earnings/host-offset.entity';

export type OffsetSource = Pick<
	HostOffset,
	| 'hostOrganizationId'
	| 'reason'
	| 'earningsReductionId'
	| 'customerRefundId'
	| 'sanctionsCaseId'
	| 'chargeIds'
	| 'createdByUserId'
>;

export function reductionOffsetSource(
	reduction: Pick<
		EarningsReduction,
		| 'id'
		| 'hostOrganizationId'
		| 'reason'
		| 'customerRefundId'
		| 'sanctionsCaseId'
		| 'chargeIds'
		| 'createdByUserId'
	>
): OffsetSource {
	return {
		hostOrganizationId: reduction.hostOrganizationId,
		reason: reduction.reason,
		earningsReductionId: reduction.id,
		customerRefundId: reduction.customerRefundId,
		sanctionsCaseId: reduction.sanctionsCaseId,
		chargeIds: reduction.chargeIds,
		createdByUserId: reduction.createdByUserId,
	};
}

export function offsetShortfall(
	manager: EntityManager,
	source: OffsetSource,
	shortfallMicroUsd: bigint,
	now: Date
): HostOffset | null {
	if (
		shortfallMicroUsd <= 0n ||
		OFFSETLESS_REDUCTION_REASONS.has(source.reason)
	) {
		return null;
	}
	return manager.create(HostOffset, {
		...source,
		amountMicroUsd: shortfallMicroUsd.toString(),
		remainingMicroUsd: shortfallMicroUsd.toString(),
		createdAt: now,
		expiresAt: addDays(now, HOST_OFFSET_WINDOW_DAYS),
	});
}
