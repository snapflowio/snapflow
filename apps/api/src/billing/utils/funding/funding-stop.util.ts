/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { addDays } from '../../../common/utils/time.util';
import { FUNDING_POLICY } from '../../constants/funding.constants';
import type { OrganizationFunding } from '../../entities/organization-funding.entity';

export interface FundingStop {
	computeStoppedAt: Date;
	storageUnpaidSince: Date;
}

export function fundingStop(
	funding: Pick<
		OrganizationFunding,
		'computeStoppedAt' | 'storageUnpaidSince'
	> | null
): FundingStop | null {
	if (!funding?.computeStoppedAt) return null;
	return {
		computeStoppedAt: funding.computeStoppedAt,
		storageUnpaidSince: funding.storageUnpaidSince ?? funding.computeStoppedAt,
	};
}

export function disksReleaseAt({
	computeStoppedAt,
}: Pick<FundingStop, 'computeStoppedAt'>): Date {
	return addDays(computeStoppedAt, FUNDING_POLICY.diskRetentionDays);
}

export function storedDataDeleteAt({
	computeStoppedAt,
	storageUnpaidSince,
}: FundingStop): Date {
	return new Date(
		Math.max(
			addDays(
				storageUnpaidSince,
				FUNDING_POLICY.storedDataRetentionDays
			).getTime(),
			addDays(computeStoppedAt, FUNDING_POLICY.storedDataNoticeDays).getTime()
		)
	);
}
