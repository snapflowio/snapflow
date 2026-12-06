/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import type { EntityData } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { BadRequestException, Injectable } from '@nestjs/common';
import { entrypointFromDockerfile } from '../../../common/utils/docker/dockerfile.util';
import { apiError } from '../../../common/utils/error/api-error.util';
import { DockerRegistrySourceService } from '../../../docker-registry/services/docker-registry-source.service';
import { GpuType } from '../../../machine/enums/gpu-type.enum';
import { OrganizationService } from '../../../organization/services/organization.service';
import { OrganizationQuotaService } from '../../../organization/services/organization-quota.service';
import { MachineSchedulingService } from '../../../placement/services/machine-scheduling.service';
import { resolveGpuTypePreferences } from '../../../placement/utils/gpu-type-preferences.util';
import { lockOrganizationAdmission } from '../../../placement/utils/organization-admission.util';
import { trustedPlatformPlacement } from '../../../placement/utils/sandbox-placement.util';
import {
	DEFAULT_SANDBOX_CPU,
	DEFAULT_SANDBOX_DISK_GIB,
	DEFAULT_SANDBOX_GPU,
	DEFAULT_SANDBOX_MEMORY_GIB,
	DEFAULT_SNAPSHOT_IMAGE_NAME,
} from '../../../sandbox/constants/sandbox.constants';
import { SandboxErrorCode } from '../../../sandbox/enums/sandbox-error-code.enum';
import type { CreateSnapshotDto } from '../../dto/create-snapshot.dto';
import { Snapshot } from '../../entities/snapshot.entity';
import { SnapshotErrorCode } from '../../enums/snapshot-error-code.enum';
import { SnapshotState } from '../../enums/snapshot-state.enum';
import { SnapshotRepository } from '../../repositories/snapshot.repository';
import {
	assertPublicImageRegistry,
	assertValidImageName,
	assertValidSnapshotName,
	normalizeEntrypoint,
} from '../../utils/snapshot-validation.util';
import { persistUniquelyNamed } from '../../utils/unique-snapshot-name.util';
import { SnapshotQuotaService } from '../snapshot-quota.service';
import { SnapshotBuildRegistrationService } from './snapshot-build-registration.service';

type CreationPlan = Readonly<{
	gpuType: GpuType | null;
}>;

@Injectable()
export class SnapshotCreationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly snapshotRepository: SnapshotRepository,
		private readonly quotas: OrganizationQuotaService,
		private readonly organizations: OrganizationService,
		private readonly machineScheduling: MachineSchedulingService,
		private readonly registrySources: DockerRegistrySourceService,
		private readonly snapshotQuota: SnapshotQuotaService,
		private readonly buildRegistration: SnapshotBuildRegistrationService
	) {}

	async createFromPull(
		organizationId: string,
		dto: CreateSnapshotDto,
		general = false
	): Promise<Snapshot> {
		const { imageName } = dto;
		if (!imageName) {
			throw new BadRequestException(
				apiError(
					SnapshotErrorCode.SOURCE_INVALID,
					'Send an image name to create a snapshot.'
				)
			);
		}
		return this.create(
			organizationId,
			dto,
			async (plan) => {
				const data: EntityData<Snapshot> = {
					id: randomUUID(),
					organizationId,
					...dto,
					gpuType: plan.gpuType,
					entrypoint: normalizeEntrypoint(dto.entrypoint),
					mem: dto.memory,
					state: SnapshotState.PENDING,
					general,
				};
				const snapshot = this.entityManager.create(Snapshot, data, {
					partial: true,
				});
				return this.snapshotRepository.insert(snapshot);
			},
			async () => {
				assertValidImageName(imageName);
				if (general) return;
				assertPublicImageRegistry(imageName);
				await this.registrySources.assertSnapshotSourceAllowed(
					imageName,
					organizationId
				);
			}
		);
	}

	async createFromBuildInfo(
		organizationId: string,
		dto: CreateSnapshotDto,
		general = false
	): Promise<Snapshot> {
		const { buildInfo } = dto;
		if (!buildInfo) {
			throw new BadRequestException(
				apiError(
					SnapshotErrorCode.SOURCE_INVALID,
					'Send build info to create a snapshot from a build.'
				)
			);
		}
		return this.create(organizationId, dto, (plan) =>
			this.entityManager.transactional(async (manager) => {
				const snapshot = manager.create(Snapshot, {
					id: randomUUID(),
					organizationId,
					name: dto.name,
					imageName: dto.imageName ?? DEFAULT_SNAPSHOT_IMAGE_NAME,
					cpu: dto.cpu ?? DEFAULT_SANDBOX_CPU,
					gpu: dto.gpu ?? DEFAULT_SANDBOX_GPU,
					disk: dto.disk ?? DEFAULT_SANDBOX_DISK_GIB,
					gpuType: plan.gpuType,
					entrypoint: normalizeEntrypoint(
						entrypointFromDockerfile(buildInfo.dockerfileContent)
					),
					mem: dto.memory ?? DEFAULT_SANDBOX_MEMORY_GIB,
					state: SnapshotState.PENDING,
					general,
				});
				await this.buildRegistration.attachBuild(manager, {
					snapshot,
					buildInfo,
				});
				return this.snapshotRepository.insert(snapshot);
			})
		);
	}

	private async create(
		organizationId: string,
		dto: CreateSnapshotDto,
		persist: (plan: CreationPlan) => Promise<Snapshot>,
		validateSource?: () => Promise<void>
	): Promise<Snapshot> {
		await this.organizations.assertActive(organizationId);
		assertValidSnapshotName(dto.name);
		await validateSource?.();

		await this.assertHasSchedulableMachine();

		const quota = await this.quotas.find(organizationId);
		const gpuTypePreferences = resolveGpuTypePreferences(
			dto.gpu ?? 0,
			dto.gpuType,
			quota.allowedGpuTypes
		);

		await this.snapshotQuota.assertAllowed(organizationId, {
			cpu: dto.cpu,
			memory: dto.memory,
			disk: dto.disk,
			gpu: dto.gpu,
		});

		const gpuType = await this.resolveSnapshotGpuType(
			organizationId,
			dto.gpu,
			gpuTypePreferences
		);
		return persistUniquelyNamed(dto.name, () =>
			this.entityManager.transactional(async (manager) => {
				await lockOrganizationAdmission(
					manager,
					this.organizations,
					organizationId
				);
				return persist({ gpuType });
			})
		);
	}

	private async assertHasSchedulableMachine(): Promise<void> {
		const hasMachine = await this.machineScheduling.hasSchedulableMachine();
		if (!hasMachine) {
			throw new BadRequestException(
				apiError(
					SandboxErrorCode.NO_AVAILABLE_MACHINE,
					'No machine can run sandboxes yet. Try again once a machine is online.'
				)
			);
		}
	}

	private async resolveSnapshotGpuType(
		organizationId: string,
		gpu: number | undefined,
		gpuTypePreferences: GpuType[] | undefined
	): Promise<GpuType | null> {
		if (!gpu) return null;

		const machine = await this.machineScheduling.findBestAvailableMachine({
			customerOrganizationId: organizationId,
			placement: trustedPlatformPlacement(),
			gpu,
			gpuType: gpuTypePreferences ?? null,
		});
		return machine.gpuType;
	}
}
