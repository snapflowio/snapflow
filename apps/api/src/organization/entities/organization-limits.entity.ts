/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PrimaryKeyProp } from '@mikro-orm/core';
import {
	Check,
	Entity,
	ManyToOne,
	Property,
} from '@mikro-orm/decorators/legacy';
import { ARCHIVE_AFTER_STOPPED_DAYS } from '@snapflow/schemas/settings/constants/settings.constants';
import { Organization } from './organization.entity';

@Entity({ tableName: 'organization_limits' })
@Check({
	name: 'CHK_organization_limits_archive_after_stopped_days',
	expression: `"archiveAfterStoppedDays" is null or "archiveAfterStoppedDays" between ${ARCHIVE_AFTER_STOPPED_DAYS.MINIMUM} and ${ARCHIVE_AFTER_STOPPED_DAYS.MAXIMUM}`,
})
export class OrganizationLimits {
	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		primary: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		foreignKeyName: 'organization_limits_organizationId_fk',
	})
	organizationId: string;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'max_cpu_per_workload',
		nullable: true,
	})
	maxCpuPerWorkload: number | null = null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'max_memory_per_workload',
		nullable: true,
	})
	maxMemoryPerWorkload: number | null = null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'max_disk_per_workload',
		nullable: true,
	})
	maxDiskPerWorkload: number | null = null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'storage_cap_gib',
		nullable: true,
	})
	storageCapGib: number | null = null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'archiveAfterStoppedDays',
		nullable: true,
	})
	archiveAfterStoppedDays: number | null = null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'authenticated_rate_limit',
		nullable: true,
	})
	authenticatedRateLimit: number | null = null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'sandbox_create_rate_limit',
		nullable: true,
	})
	sandboxCreateRateLimit: number | null = null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'sandbox_lifecycle_rate_limit',
		nullable: true,
	})
	sandboxLifecycleRateLimit: number | null = null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'authenticated_rate_limit_ttl_seconds',
		nullable: true,
	})
	authenticatedRateLimitTtlSeconds: number | null = null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'sandbox_create_rate_limit_ttl_seconds',
		nullable: true,
	})
	sandboxCreateRateLimitTtlSeconds: number | null = null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'sandbox_lifecycle_rate_limit_ttl_seconds',
		nullable: true,
	})
	sandboxLifecycleRateLimitTtlSeconds: number | null = null;

	@Property({
		type: 'boolean',
		fieldName: 'sandboxLimitedNetworkEgress',
		nullable: true,
	})
	sandboxLimitedNetworkEgress: boolean | null = null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'createdAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	createdAt: Date;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'updatedAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
		onUpdate: () => new Date(),
	})
	updatedAt: Date;

	[PrimaryKeyProp]?: 'organizationId';
}
