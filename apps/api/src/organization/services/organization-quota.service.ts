/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import type { CreateOrganizationQuotaDto } from '../dto/create-organization-quota.dto';
import { OrganizationQuotaDto } from '../dto/organization-quota.dto';
import type { UpdateOrganizationQuotaDto } from '../dto/update-organization-quota.dto';
import { Organization } from '../entities/organization.entity';
import { OrganizationQuota } from '../entities/organization-quota.entity';
import { OrganizationErrorCode } from '../enums/organization-error-code.enum';
import { organizationNotFound } from '../utils/organization-error.util';
import {
	effectiveQuota,
	emptyTierLimits,
	tierLimits,
} from '../utils/quota-tier.util';
import { OrganizationQuotaTierService } from './organization-quota-tier.service';

export interface QuotaTotals {
	cpu: number;
	memory: number;
	disk: number;
	gpu: number;
}

const NULLABLE_QUOTA_FIELDS = [
	'maxCpuPerSandbox',
	'maxMemoryPerSandbox',
	'maxDiskPerSandbox',
	'maxDiskPerNonEphemeralSandbox',
	'maxCpuPerGpuSandbox',
	'maxMemoryPerGpuSandbox',
	'maxDiskPerGpuSandbox',
] as const;

@Injectable()
export class OrganizationQuotaService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly quotaTiers: OrganizationQuotaTierService
	) {}

	async find(organizationId: string): Promise<OrganizationQuotaDto> {
		const custom = await this.customQuota(organizationId);
		const tiers = await this.quotaTiers.tiers();
		const tier = await this.quotaTiers.heldTier(organizationId);
		return new OrganizationQuotaDto(
			effectiveQuota(
				organizationId,
				tierLimits(tiers, tier) ?? emptyTierLimits(),
				custom
			)
		);
	}

	async listCustom(organizationId: string): Promise<OrganizationQuotaDto[]> {
		const quota = await this.customQuota(organizationId);
		return quota ? [new OrganizationQuotaDto(quota)] : [];
	}

	async raise(
		manager: EntityManager,
		organizationId: string,
		totals: QuotaTotals
	): Promise<void> {
		const quota = await manager.findOne(OrganizationQuota, {
			organizationId,
		});
		if (!quota) {
			manager.persist(
				new OrganizationQuota({
					organizationId,
					totalCpuQuota: totals.cpu,
					totalMemoryQuota: totals.memory,
					totalDiskQuota: totals.disk,
					totalGpuQuota: totals.gpu,
				})
			);
			return;
		}
		quota.totalCpuQuota = Math.max(quota.totalCpuQuota ?? 0, totals.cpu);
		quota.totalMemoryQuota = Math.max(quota.totalMemoryQuota, totals.memory);
		quota.totalDiskQuota = Math.max(quota.totalDiskQuota, totals.disk);
		quota.totalGpuQuota = Math.max(quota.totalGpuQuota, totals.gpu);
	}

	async create(
		organizationId: string,
		createDto: CreateOrganizationQuotaDto
	): Promise<OrganizationQuotaDto> {
		await this.findOrganizationOrFail(organizationId);
		if (await this.customQuota(organizationId)) {
			throw new ConflictException(
				apiError(
					OrganizationErrorCode.QUOTA_ALREADY_EXISTS,
					`Organization ${organizationId} already has a custom quota. Update the existing quota instead.`
				)
			);
		}

		const quota = new OrganizationQuota({
			organizationId,
			totalCpuQuota: createDto.totalCpuQuota,
			totalMemoryQuota: createDto.totalMemoryQuota,
			totalDiskQuota: createDto.totalDiskQuota,
			totalGpuQuota: createDto.totalGpuQuota,
			allowedGpuTypes: createDto.allowedGpuTypes ?? null,
			maxCpuPerSandbox: createDto.maxCpuPerSandbox ?? null,
			maxMemoryPerSandbox: createDto.maxMemoryPerSandbox ?? null,
			maxDiskPerSandbox: createDto.maxDiskPerSandbox ?? null,
			maxDiskPerNonEphemeralSandbox:
				createDto.maxDiskPerNonEphemeralSandbox ?? null,
			maxCpuPerGpuSandbox: createDto.maxCpuPerGpuSandbox ?? null,
			maxMemoryPerGpuSandbox: createDto.maxMemoryPerGpuSandbox ?? null,
			maxDiskPerGpuSandbox: createDto.maxDiskPerGpuSandbox ?? null,
		});
		await this.entityManager.persist(quota).flush();
		return new OrganizationQuotaDto(quota);
	}

	async update(
		organizationId: string,
		changes: UpdateOrganizationQuotaDto
	): Promise<void> {
		const quota = await this.findQuotaOrFail(organizationId);
		if (changes.totalCpuQuota !== undefined) {
			quota.totalCpuQuota = changes.totalCpuQuota;
		}
		quota.totalMemoryQuota = changes.totalMemoryQuota ?? quota.totalMemoryQuota;
		quota.totalDiskQuota = changes.totalDiskQuota ?? quota.totalDiskQuota;
		quota.totalGpuQuota = changes.totalGpuQuota ?? quota.totalGpuQuota;
		if (changes.allowedGpuTypes !== undefined) {
			quota.allowedGpuTypes = changes.allowedGpuTypes;
		}
		for (const field of NULLABLE_QUOTA_FIELDS) {
			const value = changes[field];
			if (value !== undefined) quota[field] = value;
		}
		await this.entityManager.flush();
	}

	async delete(organizationId: string): Promise<void> {
		const quota = await this.findQuotaOrFail(organizationId);
		await this.entityManager.remove(quota).flush();
	}

	private async findOrganizationOrFail(organizationId: string): Promise<void> {
		const organization = await this.entityManager.findOne(
			Organization,
			{ id: organizationId },
			{ fields: ['id'] }
		);
		if (!organization) {
			throw new NotFoundException(organizationNotFound(organizationId));
		}
	}

	private async findQuotaOrFail(
		organizationId: string
	): Promise<OrganizationQuota> {
		const quota = await this.customQuota(organizationId);
		if (!quota) {
			throw new NotFoundException(
				apiError(
					OrganizationErrorCode.QUOTA_NOT_FOUND,
					`Organization ${organizationId} has no custom quota. Create the quota first.`
				)
			);
		}
		return quota;
	}

	private customQuota(
		organizationId: string
	): Promise<OrganizationQuota | null> {
		return this.entityManager.findOne(OrganizationQuota, { organizationId });
	}
}
