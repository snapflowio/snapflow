/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { RECONCILIATION_SCHEDULE } from '../../usage/constants/usage-accounting.constants';
import { VolumeUsagePeriod } from '../../usage/entities/volume-usage-period.entity';
import { WorkloadBillableUsage } from '../../usage/entities/workload-billable-usage.entity';
import {
	BillingEvidenceStatus,
	BillingLineSourceType,
} from '../constants/billing.constants';

const STUCK = {
	reconcileAttempts: { $gte: RECONCILIATION_SCHEDULE.STUCK_AFTER_ATTEMPTS },
};

export async function stuckUsageReconciliations(
	manager: EntityManager
): Promise<Record<BillingLineSourceType, number>> {
	return {
		[BillingLineSourceType.WORKLOAD_USAGE_PERIOD]: await manager.count(
			WorkloadBillableUsage,
			{
				evidenceStatus: BillingEvidenceStatus.PENDING,
				evidenceHeldAt: null,
				...STUCK,
			}
		),
		[BillingLineSourceType.VOLUME_USAGE_PERIOD]: await manager.count(
			VolumeUsagePeriod,
			{ nextReconcileAt: { $ne: null }, ...STUCK }
		),
	};
}
