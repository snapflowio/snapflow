/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PrimaryKeyProp } from '@mikro-orm/core';
import { Entity, ManyToOne, Property } from '@mikro-orm/decorators/legacy';
import type { GpuType } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import { Organization } from './organization.entity';

const DEFAULT_MAX_CPU_PER_GPU_WORKLOAD = 16;
const DEFAULT_MAX_MEMORY_PER_GPU_WORKLOAD = 192;
const DEFAULT_MAX_DISK_PER_GPU_WORKLOAD = 512;

@Entity({ tableName: 'organization_quota' })
export class OrganizationQuota {
	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		primary: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'organization_quota_organizationId_fk',
	})
	organizationId: string;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'total_cpu_quota',
		nullable: true,
	})
	totalCpuQuota: number | null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'total_memory_quota',
	})
	totalMemoryQuota: number;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'total_disk_quota',
	})
	totalDiskQuota: number;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'total_gpu_quota',
		default: 0,
	})
	totalGpuQuota: number;

	@Property({
		type: 'string[]',
		columnType: 'text[]',
		fieldName: 'allowed_gpu_types',
		nullable: true,
	})
	allowedGpuTypes: GpuType[] | null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'max_cpu_per_workload',
		nullable: true,
	})
	maxCpuPerWorkload: number | null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'max_memory_per_workload',
		nullable: true,
	})
	maxMemoryPerWorkload: number | null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'max_disk_per_workload',
		nullable: true,
	})
	maxDiskPerWorkload: number | null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'max_disk_per_non_ephemeral_workload',
		nullable: true,
	})
	maxDiskPerNonEphemeralWorkload: number | null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'max_cpu_per_gpu_workload',
		nullable: true,
		default: DEFAULT_MAX_CPU_PER_GPU_WORKLOAD,
	})
	maxCpuPerGpuWorkload: number | null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'max_memory_per_gpu_workload',
		nullable: true,
		default: DEFAULT_MAX_MEMORY_PER_GPU_WORKLOAD,
	})
	maxMemoryPerGpuWorkload: number | null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'max_disk_per_gpu_workload',
		nullable: true,
		default: DEFAULT_MAX_DISK_PER_GPU_WORKLOAD,
	})
	maxDiskPerGpuWorkload: number | null;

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

	constructor(params?: {
		organizationId: string;
		totalCpuQuota?: number | null;
		totalMemoryQuota: number;
		totalDiskQuota: number;
		totalGpuQuota?: number;
		allowedGpuTypes?: GpuType[] | null;
		maxCpuPerWorkload?: number | null;
		maxMemoryPerWorkload?: number | null;
		maxDiskPerWorkload?: number | null;
		maxDiskPerNonEphemeralWorkload?: number | null;
		maxCpuPerGpuWorkload?: number | null;
		maxMemoryPerGpuWorkload?: number | null;
		maxDiskPerGpuWorkload?: number | null;
	}) {
		if (!params) return;

		this.organizationId = params.organizationId;
		this.totalCpuQuota = params.totalCpuQuota ?? null;
		this.totalMemoryQuota = params.totalMemoryQuota;
		this.totalDiskQuota = params.totalDiskQuota;
		this.totalGpuQuota = params.totalGpuQuota ?? 0;
		this.allowedGpuTypes = params.allowedGpuTypes ?? null;
		this.maxCpuPerWorkload = params.maxCpuPerWorkload ?? null;
		this.maxMemoryPerWorkload = params.maxMemoryPerWorkload ?? null;
		this.maxDiskPerWorkload = params.maxDiskPerWorkload ?? null;
		this.maxDiskPerNonEphemeralWorkload =
			params.maxDiskPerNonEphemeralWorkload ?? null;
		this.maxCpuPerGpuWorkload =
			params.maxCpuPerGpuWorkload ?? DEFAULT_MAX_CPU_PER_GPU_WORKLOAD;
		this.maxMemoryPerGpuWorkload =
			params.maxMemoryPerGpuWorkload ?? DEFAULT_MAX_MEMORY_PER_GPU_WORKLOAD;
		this.maxDiskPerGpuWorkload =
			params.maxDiskPerGpuWorkload ?? DEFAULT_MAX_DISK_PER_GPU_WORKLOAD;
	}
}
