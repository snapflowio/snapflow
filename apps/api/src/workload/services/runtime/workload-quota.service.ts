/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { OrganizationQuotaDto } from '../../../organization/dto/organization-quota.dto';
import { organizationWorkloadUsage } from '../../../organization/queries/organization-workload-usage.query';
import { OrganizationService } from '../../../organization/services/organization.service';
import { OrganizationQuotaService } from '../../../organization/services/organization-quota.service';
import { OrganizationQuotaTierService } from '../../../organization/services/organization-quota-tier.service';
import type { QuotaTierLimitKey } from '../../../organization/types/quota-tier.types';
import {
	WORKLOAD_QUOTA_RESOURCES,
	type WorkloadQuotaResource,
	type WorkloadResourceAmounts,
} from '../../../organization/utils/organization-usage.util';
import { getEffectivePerWorkloadLimits } from '../../../organization/utils/workload-limits.util';
import { lockOrganizationAdmission } from '../../../placement/utils/organization-admission.util';
import {
	PER_WORKLOAD_LIMIT_EXCEEDED_MESSAGE,
	PER_WORKLOAD_TIER_LIMIT,
	PERSISTENT_DISK_LIMIT_EXCEEDED_MESSAGE,
	QUOTA_EXCEEDED_MESSAGE,
	TOTAL_QUOTA_TIER_LIMIT,
} from '../../constants/resource-limit-messages.constants';
import { WorkloadLimitExceededException } from '../../exceptions/workload-limit-exceeded.exception';
import type { WorkloadQuotaRequest } from '../../types/workload-quota.types';
import {
	type PerWorkloadLimits,
	type PerWorkloadRequest,
	perWorkloadViolation,
} from '../../utils/per-workload-limit.util';

const NON_EPHEMERAL_WORKLOADS_FORBIDDEN = 0;

export interface PerWorkloadLimitCheck {
	organizationId: string;
	requested: PerWorkloadRequest;
	ephemeral: boolean;
	limits: PerWorkloadLimits;
}

function assertNonEphemeralDiskLimit(
	disk: number,
	maxDiskPerNonEphemeralWorkload: number | null
): void {
	if (maxDiskPerNonEphemeralWorkload === null) {
		return;
	}
	if (maxDiskPerNonEphemeralWorkload === NON_EPHEMERAL_WORKLOADS_FORBIDDEN) {
		throw WorkloadLimitExceededException.persistentNotAllowed();
	}
	if (disk > maxDiskPerNonEphemeralWorkload) {
		throw WorkloadLimitExceededException.perWorkload(
			PERSISTENT_DISK_LIMIT_EXCEEDED_MESSAGE(
				disk,
				maxDiskPerNonEphemeralWorkload
			)
		);
	}
}

@Injectable()
export class WorkloadQuotaService {
	constructor(
		private readonly organizations: OrganizationService,
		private readonly quotas: OrganizationQuotaService,
		private readonly quotaTiers: OrganizationQuotaTierService
	) {}

	async validateOrganizationQuotas(
		manager: EntityManager,
		request: WorkloadQuotaRequest
	): Promise<void> {
		await lockOrganizationAdmission(
			manager,
			this.organizations,
			request.organizationLimits.organizationId
		);
		const quota = await this.resolveQuota(request);
		await this.assertRequestPerWorkloadLimits(request, quota);
		await this.assertTotalQuota(manager, request, quota);
	}

	async assertPerWorkloadLimits(check: PerWorkloadLimitCheck): Promise<void> {
		const violation = perWorkloadViolation(check.requested, check.limits);
		if (violation) {
			throw WorkloadLimitExceededException.perWorkload(
				PER_WORKLOAD_LIMIT_EXCEEDED_MESSAGE[violation.resource](
					violation.requested,
					violation.maximum,
					await this.tierHint(
						check.organizationId,
						PER_WORKLOAD_TIER_LIMIT[violation.resource]
					)
				)
			);
		}
		const { disk } = check.requested;
		if (!check.ephemeral && disk !== undefined) {
			assertNonEphemeralDiskLimit(
				disk,
				check.limits.maxDiskPerNonEphemeralWorkload
			);
		}
	}

	private assertRequestPerWorkloadLimits(
		request: WorkloadQuotaRequest,
		quota: OrganizationQuotaDto | null | undefined
	): Promise<void> {
		const { cpu, memory, disk, gpu } = request.usage;
		return this.assertPerWorkloadLimits({
			organizationId: request.organizationLimits.organizationId,
			requested: { cpu, memory, disk },
			ephemeral: request.ephemeral,
			limits: getEffectivePerWorkloadLimits(
				request.organizationLimits,
				quota,
				request.gpuEnabled ?? gpu > 0
			),
		});
	}

	private tierHint(
		organizationId: string,
		limit: QuotaTierLimitKey
	): Promise<string> {
		return this.quotaTiers.limitHint(organizationId, limit);
	}

	private async resolveQuota(
		request: WorkloadQuotaRequest
	): Promise<OrganizationQuotaDto> {
		return (
			request.quota ??
			(await this.quotas.find(request.organizationLimits.organizationId))
		);
	}

	private async assertTotalQuota(
		manager: EntityManager,
		request: WorkloadQuotaRequest,
		quota: OrganizationQuotaDto
	): Promise<void> {
		const { organizationId } = request.organizationLimits;
		const limits: WorkloadResourceAmounts = {
			cpu: quota.totalCpuQuota ?? 0,
			memory: quota.totalMemoryQuota,
			disk: quota.totalDiskQuota,
			gpu: quota.totalGpuQuota,
		};
		const exceeded =
			request.usage.gpu > 0 && limits.gpu === 0
				? 'gpu'
				: await this.exceededResource(manager, request, limits);
		if (exceeded) {
			throw WorkloadLimitExceededException.quota(
				QUOTA_EXCEEDED_MESSAGE[exceeded](
					limits[exceeded],
					await this.tierHint(organizationId, TOTAL_QUOTA_TIER_LIMIT[exceeded])
				)
			);
		}
	}

	private async exceededResource(
		manager: EntityManager,
		request: WorkloadQuotaRequest,
		limits: WorkloadResourceAmounts
	): Promise<WorkloadQuotaResource | undefined> {
		const used = await organizationWorkloadUsage(
			manager,
			request.organizationLimits.organizationId,
			request.excludeWorkloadIds ?? []
		);
		const replicas = request.replicas ?? 1;
		return WORKLOAD_QUOTA_RESOURCES.find(
			(resource) =>
				used[resource] + request.usage[resource] * replicas > limits[resource]
		);
	}
}
