/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { BuildInfo } from '../../build/entities/build-info.entity';
import type { BuildImagePayload } from '../../machine/dto/contract/image-build.dto';
import type { PrepareComposePayload } from '../../machine/dto/contract/prepare-compose.dto';
import { Machine } from '../../machine/entities/machine.entity';
import { ImageBuildKind } from '../../machine/enums/image-build-kind.enum';
import { normalizeBuildContextHashes } from '../../object-storage/services/object-storage.service';
import { Registry } from '../../registry/entities/registry.entity';
import { MachineRegistryCredentialService } from '../../registry/services/access/machine-registry-credential.service';
import { SnapshotManagerRegistryService } from '../../registry/services/snapshot-manager-registry.service';
import type { Snapshot } from '../../snapshot/entities/snapshot.entity';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadPlacement } from '../../workload/entities/workload-placement.entity';
import { SNAPSHOT_BUILD_TIMEOUT_SECONDS } from '../constants/job-execution.constants';
import type { Job } from '../entities/job.entity';
import { JobType } from '../enums/job-type.enum';
import { ResourceType } from '../enums/resource-type.enum';
import type { ResourceTypeForJobType } from '../types/job-type-map.types';
import type { VolumeBackupReference } from '../types/stored-job-payload.types';
import {
	backupVolumesPayload,
	buildImagePayload,
	createWorkloadBackupPayload,
	inspectSnapshotPayload,
	prepareComposePayload,
	publishSnapshotPayload,
	snapshotWorkloadPayload,
} from '../utils/job-payloads.util';
import { JobService } from './job.service';
import { type BuildInputs, JobBuildCipher } from './job-build-cipher.service';

export interface BuildRegistries {
	sources: readonly Registry[];
	target?: Registry;
}

export interface ImageBuildRequest
	extends BuildInputs,
		Pick<BuildImagePayload, 'image' | 'timeoutSeconds' | 'reservation'> {
	machineId: string;
	resourceType: ResourceTypeForJobType<JobType.BUILD_IMAGE>;
	resourceId: string;
	organizationId: string;
	contextHashes?: readonly string[];
	registries: BuildRegistries;
}

export interface ComposePreparationRequest
	extends Omit<
		PrepareComposePayload,
		'contexts' | 'registry' | 'mirrorRegistry'
	> {
	machineId: string;
	workloadId: string;
	contextHashes?: readonly string[];
	registry: Registry;
}

@Injectable()
export class MachineJobDispatchService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly jobService: JobService,
		private readonly registryCredentials: MachineRegistryCredentialService,
		private readonly snapshotManagerRegistry: SnapshotManagerRegistryService,
		private readonly buildCipher: JobBuildCipher
	) {}

	async createWorkloadBackup(
		machine: Machine,
		workload: Workload,
		backupSnapshotName: string,
		registry: Registry,
		volumeBackups: VolumeBackupReference[]
	): Promise<void> {
		const { assignmentGeneration } = await this.activePlacement(
			machine,
			workload.id
		);
		const reference = this.registryCredentials.reference(registry);
		await this.jobService.createJob(
			null,
			JobType.CREATE_WORKLOAD_BACKUP,
			machine.id,
			ResourceType.WORKLOAD,
			workload.id,
			createWorkloadBackupPayload(
				backupSnapshotName,
				reference.credentials,
				volumeBackups,
				assignmentGeneration
			),
			{
				assignmentGeneration,
				supersedePending: true,
				registrySources: { registry: reference.registryId },
			}
		);
	}

	async backupVolumes(
		machine: Pick<Machine, 'id'>,
		workloadId: string,
		volumeBackups: VolumeBackupReference[]
	): Promise<void> {
		const { assignmentGeneration } = await this.activePlacement(
			machine,
			workloadId
		);
		await this.jobService.createJob(
			null,
			JobType.BACKUP_VOLUMES,
			machine.id,
			ResourceType.WORKLOAD,
			workloadId,
			backupVolumesPayload(volumeBackups, assignmentGeneration),
			{ assignmentGeneration }
		);
	}

	async buildSnapshot(
		machine: Pick<Machine, 'id'>,
		buildInfo: BuildInfo,
		organizationId: string,
		registries: BuildRegistries
	): Promise<void> {
		if (!buildInfo.dockerfileContent) {
			throw new Error(`Build ${buildInfo.snapshotRef} has no Dockerfile`);
		}
		await this.buildImage(null, {
			machineId: machine.id,
			resourceType: ResourceType.SNAPSHOT,
			resourceId: buildInfo.snapshotRef,
			image: buildInfo.snapshotRef,
			organizationId,
			contextHashes: normalizeBuildContextHashes(buildInfo.contextHashes ?? []),
			definition: {
				kind: ImageBuildKind.DOCKERFILE,
				dockerfile: buildInfo.dockerfileContent,
				singlePageApp: false,
				variables: {},
				arguments: {},
				secrets: {},
				cleanCache: false,
			},
			patches: [],
			timeoutSeconds: SNAPSHOT_BUILD_TIMEOUT_SECONDS,
			registries,
		});
	}

	buildImage(
		manager: EntityManager | null,
		{
			machineId,
			resourceType,
			resourceId,
			image,
			organizationId,
			contextHashes = [],
			definition,
			git,
			patches,
			timeoutSeconds,
			reservation,
			registries,
		}: ImageBuildRequest
	): Promise<Job> {
		const jobId = randomUUID();
		const sources = registries.sources.map((source) =>
			this.registryCredentials.reference(source)
		);
		const target = registries.target
			? this.registryCredentials.reference(registries.target)
			: undefined;
		const mirror = this.registryCredentials.reference(
			this.snapshotManagerRegistry.transient()
		);
		return this.jobService.createJob(
			manager,
			JobType.BUILD_IMAGE,
			machineId,
			resourceType,
			resourceId,
			buildImagePayload({
				...this.buildCipher.seal(
					{ jobId, organizationId },
					{ definition, git, patches }
				),
				image,
				ownerId: organizationId,
				contextHashes,
				timeoutSeconds,
				reservation,
				sourceRegistries: sources.map(({ credentials }) => credentials),
				registry: target?.credentials,
				mirrorRegistry: mirror.credentials,
			}),
			{
				id: jobId,
				assignmentGeneration: reservation?.assignmentGeneration,
				registrySources: {
					sourceRegistries: sources.map(({ registryId }) => registryId),
					registry: target?.registryId,
					mirrorRegistry: mirror.registryId,
				},
			}
		);
	}

	prepareCompose(
		manager: EntityManager,
		{
			machineId,
			workloadId,
			git,
			composeFile,
			patches,
			variables,
			environmentFile,
			mountedFiles,
			contextHashes = [],
			registry,
			...request
		}: ComposePreparationRequest
	): Promise<Job> {
		const jobId = randomUUID();
		const target = this.registryCredentials.reference(registry);
		const mirror = this.registryCredentials.reference(
			this.snapshotManagerRegistry.transient()
		);
		return this.jobService.createJob(
			manager,
			JobType.PREPARE_COMPOSE,
			machineId,
			ResourceType.WORKLOAD,
			workloadId,
			prepareComposePayload({
				...request,
				contextHashes,
				...this.buildCipher.sealCompose(
					{ jobId, organizationId: request.ownerId },
					{
						git,
						composeFile,
						patches,
						variables,
						environmentFile,
						mountedFiles,
					}
				),
				registry: target.credentials,
				mirrorRegistry: mirror.credentials,
			}),
			{
				id: jobId,
				assignmentGeneration: request.reservation.assignmentGeneration,
				registrySources: {
					registry: target.registryId,
					mirrorRegistry: mirror.registryId,
				},
			}
		);
	}

	async publishSnapshot(
		machine: Pick<Machine, 'id'>,
		sourceRef: string,
		sourceRegistry: Registry | undefined,
		destinationRef: string,
		destinationRegistry: Registry
	): Promise<Job> {
		const source = sourceRegistry
			? this.registryCredentials.reference(sourceRegistry)
			: undefined;
		const destination = this.registryCredentials.reference(destinationRegistry);
		return this.jobService.createJob(
			null,
			JobType.PUBLISH_SNAPSHOT,
			machine.id,
			ResourceType.SNAPSHOT,
			destinationRef,
			publishSnapshotPayload({
				sourceRef,
				sourceRegistry: source?.credentials,
				destinationRef,
				destinationRegistry: destination.credentials,
			}),
			{
				registrySources: {
					sourceRegistry: source?.registryId,
					destinationRegistry: destination.registryId,
				},
			}
		);
	}

	async inspectSnapshotInRegistry(
		machine: Pick<Machine, 'id'>,
		snapshot: Pick<Snapshot, 'id'>,
		imageName: string,
		registry?: Registry
	): Promise<void> {
		const reference = registry
			? this.registryCredentials.reference(registry)
			: undefined;
		await this.jobService.createJob(
			null,
			JobType.INSPECT_SNAPSHOT_IN_REGISTRY,
			machine.id,
			ResourceType.SNAPSHOT,
			snapshot.id,
			inspectSnapshotPayload(imageName, reference?.credentials),
			{
				supersedePending: true,
				registrySources: { registry: reference?.registryId },
			}
		);
	}

	async createSnapshotFromSandbox(
		machine: Machine,
		workloadId: string,
		reference: string,
		registry: Registry
	): Promise<void> {
		const { assignmentGeneration } = await this.activePlacement(
			machine,
			workloadId
		);
		const target = this.registryCredentials.reference(registry);
		await this.jobService.createJob(
			null,
			JobType.SNAPSHOT_WORKLOAD,
			machine.id,
			ResourceType.WORKLOAD,
			workloadId,
			snapshotWorkloadPayload(
				reference,
				target.credentials,
				assignmentGeneration
			),
			{
				assignmentGeneration,
				registrySources: { registry: target.registryId },
			}
		);
	}

	private async activePlacement(
		machine: Pick<Machine, 'id'>,
		workloadId: string
	): Promise<WorkloadPlacement> {
		const placement = await this.entityManager.findOne(WorkloadPlacement, {
			workloadId,
			machineId: machine.id,
			releasedAt: null,
		});
		if (!placement) {
			throw new Error(
				`Workload ${workloadId} has no active placement on Machine ${machine.id}`
			);
		}
		return placement;
	}
}
