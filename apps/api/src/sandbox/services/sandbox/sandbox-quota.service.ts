/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { ForbiddenException, Injectable } from '@nestjs/common';
import type { OrganizationQuotaDto } from '../../../organization/dto/organization-quota.dto';
import { organizationSandboxUsage } from '../../../organization/queries/organization-sandbox-usage.query';
import { OrganizationService } from '../../../organization/services/organization.service';
import { OrganizationQuotaService } from '../../../organization/services/organization-quota.service';
import { OrganizationQuotaTierService } from '../../../organization/services/organization-quota-tier.service';
import type { QuotaTierLimitKey } from '../../../organization/types/quota-tier.types';
import {
	SANDBOX_QUOTA_RESOURCES,
	type SandboxQuotaResource,
	type SandboxResourceAmounts,
} from '../../../organization/utils/organization-usage.util';
import { getEffectivePerSandboxLimits } from '../../../organization/utils/sandbox-limits.util';
import { lockOrganizationAdmission } from '../../../placement/utils/organization-admission.util';
import {
	PER_SANDBOX_LIMIT_EXCEEDED_MESSAGE,
	PER_SANDBOX_TIER_LIMIT,
	PERSISTENT_DISK_LIMIT_EXCEEDED_MESSAGE,
	QUOTA_EXCEEDED_MESSAGE,
	SANDBOX_CLASS_NOT_ALLOWED_MESSAGE,
	TOTAL_QUOTA_TIER_LIMIT,
} from '../../constants/resource-limit-messages.constants';
import { SandboxClass } from '../../enums/sandbox-class.enum';
import { SandboxErrorCode } from '../../enums/sandbox-error-code.enum';
import { SandboxLimitExceededException } from '../../exceptions/sandbox-limit-exceeded.exception';
import type { SandboxQuotaRequest } from '../../types/sandbox-quota.types';
import {
	type PerSandboxLimits,
	type PerSandboxRequest,
	perSandboxViolation,
} from '../../utils/per-sandbox-limit.util';

const NON_EPHEMERAL_SANDBOXES_FORBIDDEN = 0;

export interface PerSandboxLimitCheck {
	organizationId: string;
	sandboxClass: SandboxClass;
	requested: PerSandboxRequest;
	ephemeral: boolean;
	limits: PerSandboxLimits;
}

function assertNonEphemeralDiskLimit(
	disk: number,
	maxDiskPerNonEphemeralSandbox: number | null
): void {
	if (maxDiskPerNonEphemeralSandbox === null) {
		return;
	}
	if (maxDiskPerNonEphemeralSandbox === NON_EPHEMERAL_SANDBOXES_FORBIDDEN) {
		throw SandboxLimitExceededException.persistentNotAllowed();
	}
	if (disk > maxDiskPerNonEphemeralSandbox) {
		throw SandboxLimitExceededException.perSandbox(
			PERSISTENT_DISK_LIMIT_EXCEEDED_MESSAGE(
				disk,
				maxDiskPerNonEphemeralSandbox
			)
		);
	}
}

@Injectable()
export class SandboxQuotaService {
	constructor(
		private readonly organizations: OrganizationService,
		private readonly quotas: OrganizationQuotaService,
		private readonly quotaTiers: OrganizationQuotaTierService
	) {}

	async validateOrganizationQuotas(
		manager: EntityManager,
		request: SandboxQuotaRequest
	): Promise<void> {
		await lockOrganizationAdmission(
			manager,
			this.organizations,
			request.organizationLimits.organizationId
		);
		if (request.ownMachinesOnly) {
			await this.assertRequestPerSandboxLimits(request, request.quota);
			return;
		}
		const quota = await this.resolveQuota(request);
		await this.assertRequestPerSandboxLimits(request, quota);
		await this.assertTotalQuota(manager, request, quota);
	}

	async assertPerSandboxLimits(check: PerSandboxLimitCheck): Promise<void> {
		const violation = perSandboxViolation(check.requested, check.limits);
		if (violation) {
			throw SandboxLimitExceededException.perSandbox(
				PER_SANDBOX_LIMIT_EXCEEDED_MESSAGE[violation.resource](
					violation.requested,
					violation.maximum,
					await this.tierHint(
						check.organizationId,
						check.sandboxClass,
						PER_SANDBOX_TIER_LIMIT[violation.resource]
					)
				)
			);
		}
		const { disk } = check.requested;
		if (!check.ephemeral && disk !== undefined) {
			assertNonEphemeralDiskLimit(
				disk,
				check.limits.maxDiskPerNonEphemeralSandbox
			);
		}
	}

	private assertRequestPerSandboxLimits(
		request: SandboxQuotaRequest,
		quota: OrganizationQuotaDto | null | undefined
	): Promise<void> {
		const { cpu, memory, disk, gpu } = request.usage;
		return this.assertPerSandboxLimits({
			organizationId: request.organizationLimits.organizationId,
			sandboxClass: request.sandboxClass,
			requested: { cpu, memory, disk },
			ephemeral: request.ephemeral,
			limits: getEffectivePerSandboxLimits(
				request.organizationLimits,
				quota,
				request.gpuEnabled ?? gpu > 0
			),
		});
	}

	private tierHint(
		organizationId: string,
		sandboxClass: SandboxClass,
		limit: QuotaTierLimitKey
	): Promise<string> {
		return this.quotaTiers.limitHint(organizationId, sandboxClass, limit);
	}

	private async resolveQuota(
		request: SandboxQuotaRequest
	): Promise<OrganizationQuotaDto> {
		const { organizationLimits, sandboxClass } = request;
		const quota =
			request.quota ??
			(await this.quotas.find(organizationLimits.organizationId, sandboxClass));
		if (!quota) {
			throw new ForbiddenException({
				code: SandboxErrorCode.CLASS_NOT_ALLOWED,
				message: SANDBOX_CLASS_NOT_ALLOWED_MESSAGE(sandboxClass),
			});
		}
		return quota;
	}

	private async assertTotalQuota(
		manager: EntityManager,
		request: SandboxQuotaRequest,
		quota: OrganizationQuotaDto
	): Promise<void> {
		const { organizationId } = request.organizationLimits;
		const limits: SandboxResourceAmounts = {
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
			throw SandboxLimitExceededException.quota(
				QUOTA_EXCEEDED_MESSAGE[exceeded](
					limits[exceeded],
					await this.tierHint(
						organizationId,
						request.sandboxClass,
						TOTAL_QUOTA_TIER_LIMIT[exceeded]
					)
				)
			);
		}
	}

	private async exceededResource(
		manager: EntityManager,
		request: SandboxQuotaRequest,
		limits: SandboxResourceAmounts
	): Promise<SandboxQuotaResource | undefined> {
		const used = await organizationSandboxUsage(
			manager,
			{
				organizationId: request.organizationLimits.organizationId,
				sandboxClass: request.sandboxClass,
			},
			request.excludeSandboxId ?? null
		);
		return SANDBOX_QUOTA_RESOURCES.find(
			(resource) => used[resource] + request.usage[resource] > limits[resource]
		);
	}
}
