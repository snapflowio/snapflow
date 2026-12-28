/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { OrganizationLimitsService } from '../../organization/services/organization-limits.service';
import { OrganizationQuotaService } from '../../organization/services/organization-quota.service';
import { OrganizationQuotaTierService } from '../../organization/services/organization-quota-tier.service';
import { OrganizationStorageCapService } from '../../organization/services/organization-storage-cap.service';
import { getEffectivePerWorkloadLimits } from '../../organization/utils/workload-limits.util';
import {
	GPU_SNAPSHOT_NOT_ALLOWED_MESSAGE,
	PER_WORKLOAD_LIMIT_EXCEEDED_MESSAGE,
	PER_WORKLOAD_TIER_LIMIT,
	TOTAL_QUOTA_TIER_LIMIT,
} from '../../workload/constants/resource-limit-messages.constants';
import { WorkloadLimitExceededException } from '../../workload/exceptions/workload-limit-exceeded.exception';
import { perWorkloadViolation } from '../../workload/utils/per-workload-limit.util';

type SnapshotResourceRequest = Readonly<{
	cpu?: number;
	memory?: number;
	disk?: number;
	gpu?: number;
}>;

@Injectable()
export class SnapshotQuotaService {
	constructor(
		private readonly organizationLimitsService: OrganizationLimitsService,
		private readonly quotas: OrganizationQuotaService,
		private readonly storageCap: OrganizationStorageCapService,
		private readonly quotaTiers: OrganizationQuotaTierService
	) {}

	async assertAllowed(
		organizationId: string,
		{ cpu, memory, disk, gpu }: SnapshotResourceRequest
	): Promise<void> {
		const organizationLimits =
			await this.organizationLimitsService.get(organizationId);
		const quota = await this.quotas.find(organizationId);

		const violation = perWorkloadViolation(
			{ cpu, memory, disk },
			getEffectivePerWorkloadLimits(organizationLimits, quota, (gpu ?? 0) > 0)
		);
		if (violation) {
			throw WorkloadLimitExceededException.perWorkload(
				PER_WORKLOAD_LIMIT_EXCEEDED_MESSAGE[violation.resource](
					violation.requested,
					violation.maximum,
					await this.quotaTiers.limitHint(
						organizationId,
						PER_WORKLOAD_TIER_LIMIT[violation.resource]
					)
				)
			);
		}

		if (gpu && quota.totalGpuQuota === 0) {
			throw WorkloadLimitExceededException.quota(
				GPU_SNAPSHOT_NOT_ALLOWED_MESSAGE(
					await this.quotaTiers.limitHint(
						organizationId,
						TOTAL_QUOTA_TIER_LIMIT.gpu
					)
				)
			);
		}

		await this.storageCap.assertAvailable(organizationId);
	}
}
