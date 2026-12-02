/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { storedBytes } from '../../../billing/queries/stored-bytes.query';
import { mapSequentially } from '../../../common/utils/concurrency/sequential-async.util';
import { BYTES_PER_GIBIBYTE } from '../../../marketplace/constants/pricing.constants';
import { SettingsService } from '../../../settings/services/settings.service';
import { Snapshot } from '../../../snapshot/entities/snapshot.entity';
import { Volume } from '../../../volume/entities/volume.entity';
import { VolumeState } from '../../../volume/enums/volume-state.enum';
import { SNAPSHOT_STATES_CONSUMING_RESOURCES } from '../../constants/snapshot-states-consuming-resources.constants';
import type {
	OrganizationUsageOverviewDto,
	QuotaUsageOverviewDto,
} from '../../dto/organization-usage-overview.dto';
import { organizationSandboxUsage } from '../../queries/organization-sandbox-usage.query';
import { storageCapGib } from '../../utils/storage-cap.util';
import { OrganizationLimitsService } from '../organization-limits.service';
import { OrganizationQuotaService } from '../organization-quota.service';

@Injectable()
export class OrganizationUsageOverviewService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly organizationLimits: OrganizationLimitsService,
		private readonly quotas: OrganizationQuotaService,
		private readonly settings: SettingsService
	) {}

	async getUsageOverview(
		organizationId: string
	): Promise<OrganizationUsageOverviewDto> {
		const limits = await this.organizationLimits.get(organizationId);
		const quotas = await this.quotas.list(organizationId);

		const quotaUsage: QuotaUsageOverviewDto[] = await mapSequentially(
			quotas,
			async (quota) => {
				const used = await organizationSandboxUsage(
					this.entityManager,
					{ organizationId, sandboxClass: quota.sandboxClass },
					null
				);

				const usage: QuotaUsageOverviewDto = {
					sandboxClass: quota.sandboxClass,
					totalCpuQuota: quota.totalCpuQuota ?? 0,
					totalMemoryQuota: quota.totalMemoryQuota,
					totalDiskQuota: quota.totalDiskQuota,
					totalGpuQuota: quota.totalGpuQuota,
					currentCpuUsage: used.cpu,
					currentMemoryUsage: used.memory,
					currentDiskUsage: used.disk,
					currentGpuUsage: used.gpu,
					maxCpuPerSandbox: quota.maxCpuPerSandbox,
					maxMemoryPerSandbox: quota.maxMemoryPerSandbox,
					maxDiskPerSandbox: quota.maxDiskPerSandbox,
					maxDiskPerNonEphemeralSandbox: quota.maxDiskPerNonEphemeralSandbox,
					maxCpuPerGpuSandbox: quota.maxCpuPerGpuSandbox,
					maxMemoryPerGpuSandbox: quota.maxMemoryPerGpuSandbox,
					maxDiskPerGpuSandbox: quota.maxDiskPerGpuSandbox,
				};
				if (quota.allowedGpuTypes) {
					usage.allowedGpuTypes = quota.allowedGpuTypes;
				}

				return usage;
			}
		);

		const currentSnapshotUsage = await this.entityManager.count(Snapshot, {
			organizationId,
			state: { $in: SNAPSHOT_STATES_CONSUMING_RESOURCES },
		});
		const currentVolumeUsage = await this.entityManager.count(Volume, {
			organizationId,
			state: { $ne: VolumeState.DELETED },
		});

		const [stored] = await storedBytes(this.entityManager, organizationId);
		return {
			quotaUsage,
			currentSnapshotUsage,
			currentVolumeUsage,
			storedBytes: (stored?.storedBytes ?? 0n).toString(),
			storageCapBytes: (
				BigInt(storageCapGib(limits, await this.settings.get())) *
				BYTES_PER_GIBIBYTE
			).toString(),
		};
	}
}
