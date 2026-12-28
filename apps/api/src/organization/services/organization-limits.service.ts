/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { Redis } from 'ioredis';
import { withoutUndefined } from '../../common/utils/defined-fields.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { SettingsService } from '../../settings/services/settings.service';
import type { SettingsSnapshot } from '../../settings/types/settings.types';
import {
	ORGANIZATION_LIMIT_DEFAULTS,
	organizationRateLimitsCacheKey,
} from '../constants/organization-limits.constants';
import type { UpdateOrganizationLimitsDto } from '../dto/organization-limits.dto';
import { Organization } from '../entities/organization.entity';
import { OrganizationLimits } from '../entities/organization-limits.entity';
import type { EffectiveOrganizationLimits } from '../types/organization-limits.types';
import { organizationNotFound } from '../utils/organization-error.util';

@Injectable()
export class OrganizationLimitsService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly settings: SettingsService,
		@InjectRedis() private readonly redis: Redis
	) {}

	async get(organizationId: string): Promise<EffectiveOrganizationLimits> {
		const [stored, settings] = await Promise.all([
			this.entityManager
				.fork({ keepTransactionContext: true })
				.findOne(OrganizationLimits, { organizationId }),
			this.settings.get(),
		]);
		return effectiveLimits(organizationId, stored, settings);
	}

	async update(
		organizationId: string,
		dto: UpdateOrganizationLimitsDto
	): Promise<EffectiveOrganizationLimits> {
		await this.entityManager.fork().transactional(async (manager) => {
			const organization = await manager.findOne(
				Organization,
				{ id: organizationId },
				{ fields: ['id'] }
			);
			if (!organization) {
				throw new NotFoundException(organizationNotFound(organizationId));
			}
			await manager.upsert(
				OrganizationLimits,
				{
					...withoutUndefined(dto),
					organizationId,
					updatedAt: await databaseNow(manager),
				},
				{ onConflictFields: ['organizationId'] }
			);
		});
		await this.redis.del(organizationRateLimitsCacheKey(organizationId));
		return this.get(organizationId);
	}
}

function effectiveLimits(
	organizationId: string,
	stored: OrganizationLimits | null,
	settings: SettingsSnapshot
): EffectiveOrganizationLimits {
	return {
		organizationId,
		maxCpuPerWorkload: stored?.maxCpuPerWorkload ?? settings.maxCpuPerWorkload,
		maxMemoryPerWorkload:
			stored?.maxMemoryPerWorkload ?? settings.maxMemoryPerWorkload,
		maxDiskPerWorkload:
			stored?.maxDiskPerWorkload ?? settings.maxDiskPerWorkload,
		sandboxLimitedNetworkEgress:
			stored?.sandboxLimitedNetworkEgress ??
			ORGANIZATION_LIMIT_DEFAULTS.sandboxLimitedNetworkEgress,
		storageCapGib: stored?.storageCapGib ?? null,
		archiveAfterStoppedDays: stored?.archiveAfterStoppedDays ?? null,
		authenticatedRateLimit: stored?.authenticatedRateLimit ?? null,
		sandboxCreateRateLimit: stored?.sandboxCreateRateLimit ?? null,
		sandboxLifecycleRateLimit: stored?.sandboxLifecycleRateLimit ?? null,
		authenticatedRateLimitTtlSeconds:
			stored?.authenticatedRateLimitTtlSeconds ?? null,
		sandboxCreateRateLimitTtlSeconds:
			stored?.sandboxCreateRateLimitTtlSeconds ?? null,
		sandboxLifecycleRateLimitTtlSeconds:
			stored?.sandboxLifecycleRateLimitTtlSeconds ?? null,
	};
}
