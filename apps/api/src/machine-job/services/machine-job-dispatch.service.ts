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
import type { VolumeBackupRequest } from '@snapflow/machine-proto';
import { DockerRegistry } from '../../docker-registry/entities/docker-registry.entity';
import { MachineRegistryCredentialService } from '../../docker-registry/services/access/machine-registry-credential.service';
import { Machine } from '../../machine/entities/machine.entity';
import { normalizeBuildContextHashes } from '../../object-storage/services/object-storage.service';
import { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { SandboxPlacement } from '../../sandbox/entities/sandbox-placement.entity';
import { BuildInfo } from '../../snapshot/entities/build-info.entity';
import { JobStatus } from '../enums/job-status.enum';
import { JobType } from '../enums/job-type.enum';
import { ResourceType } from '../enums/resource-type.enum';
import {
	backupVolumesPayload,
	buildSnapshotPayload,
	createBackupPayload,
	inspectSnapshotPayload,
	publishSnapshotPayload,
	snapshotSandboxPayload,
} from '../utils/job-payloads.util';
import {
	getSnapshotDigestJobResultMetadata,
	type SnapshotDigestJobResultMetadata,
} from '../utils/job-result-metadata.util';
import { JobService } from './job.service';

const INSPECT_SNAPSHOT_TIMEOUT_MS = 30_000;

@Injectable()
export class MachineJobDispatchService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly jobService: JobService,
		private readonly registryCredentials: MachineRegistryCredentialService
	) {}

	async createBackup(
		machine: Machine,
		sandbox: Sandbox,
		backupSnapshotName: string,
		registry: DockerRegistry,
		volumeBackups: VolumeBackupRequest[]
	): Promise<void> {
		const { assignmentGeneration } = await this.activePlacement(
			machine,
			sandbox.id
		);
		const reference = this.registryCredentials.reference(registry);
		await this.jobService.createJob(
			null,
			JobType.CREATE_BACKUP,
			machine.id,
			ResourceType.SANDBOX,
			sandbox.id,
			createBackupPayload(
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
		sandboxId: string,
		volumeBackups: VolumeBackupRequest[]
	): Promise<void> {
		const { assignmentGeneration } = await this.activePlacement(
			machine,
			sandboxId
		);
		await this.jobService.createJob(
			null,
			JobType.BACKUP_VOLUMES,
			machine.id,
			ResourceType.SANDBOX,
			sandboxId,
			backupVolumesPayload(volumeBackups, assignmentGeneration),
			{ assignmentGeneration }
		);
	}

	async buildSnapshot(
		machine: Machine,
		buildInfo: BuildInfo,
		organizationId: string,
		cacheRegistry: DockerRegistry,
		sourceRegistries?: DockerRegistry[],
		registry?: DockerRegistry,
		pushToInternalRegistry?: boolean
	): Promise<void> {
		const sources = sourceRegistries?.map((source) =>
			this.registryCredentials.reference(source)
		);
		const target = registry
			? this.registryCredentials.reference(registry)
			: undefined;
		const cache = this.registryCredentials.reference(cacheRegistry);
		await this.jobService.createJob(
			null,
			JobType.BUILD_SNAPSHOT,
			machine.id,
			ResourceType.SNAPSHOT,
			buildInfo.snapshotRef,
			buildSnapshotPayload({
				snapshot: buildInfo.snapshotRef,
				dockerfile: buildInfo.dockerfileContent ?? undefined,
				ownerId: organizationId,
				contextHashes: normalizeBuildContextHashes(
					buildInfo.contextHashes ?? []
				),
				pushToInternalRegistry,
				sourceRegistries: sources?.map(({ credentials }) => credentials),
				registry: target?.credentials,
				cacheRegistry: cache.credentials,
			}),
			{
				registrySources: {
					sourceRegistries: sources?.map(({ registryId }) => registryId),
					registry: target?.registryId,
					cacheRegistry: cache.registryId,
				},
			}
		);
	}

	async publishSnapshot(
		machine: Machine,
		sourceRef: string,
		sourceRegistry: DockerRegistry | undefined,
		destinationRef: string,
		destinationRegistry: DockerRegistry
	): Promise<void> {
		const source = sourceRegistry
			? this.registryCredentials.reference(sourceRegistry)
			: undefined;
		const destination = this.registryCredentials.reference(destinationRegistry);
		await this.jobService.createJob(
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
		machine: Machine,
		snapshotName: string,
		registry?: DockerRegistry
	): Promise<SnapshotDigestJobResultMetadata> {
		const reference = registry
			? this.registryCredentials.reference(registry)
			: undefined;
		const job = await this.jobService.createJob(
			null,
			JobType.INSPECT_SNAPSHOT_IN_REGISTRY,
			machine.id,
			ResourceType.SNAPSHOT,
			snapshotName,
			inspectSnapshotPayload(snapshotName, reference?.credentials),
			{
				supersedePending: true,
				registrySources: { registry: reference?.registryId },
			}
		);
		const completedJob = await this.jobService.waitJobCompletion(
			job.id,
			INSPECT_SNAPSHOT_TIMEOUT_MS
		);
		if (!completedJob) {
			throw new Error(
				`Inspect job ${job.id} for snapshot ${snapshotName} disappeared before machine ${machine.id} completed it`
			);
		}
		if (completedJob.status !== JobStatus.COMPLETED) {
			throw new Error(
				`Snapshot ${snapshotName} failed to inspect in registry on machine ${machine.id}. Error: ${completedJob.errorMessage}`
			);
		}
		const resultMetadata = getSnapshotDigestJobResultMetadata(completedJob);
		if (!resultMetadata) {
			throw new Error(
				`Snapshot ${snapshotName} returned invalid registry metadata on machine ${machine.id}`
			);
		}
		return resultMetadata;
	}

	async createSnapshotFromSandbox(
		machine: Machine,
		sandboxId: string,
		reference: string,
		registry: DockerRegistry
	): Promise<void> {
		const { assignmentGeneration } = await this.activePlacement(
			machine,
			sandboxId
		);
		const target = this.registryCredentials.reference(registry);
		await this.jobService.createJob(
			null,
			JobType.SNAPSHOT_SANDBOX,
			machine.id,
			ResourceType.SANDBOX,
			sandboxId,
			snapshotSandboxPayload(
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
		sandboxId: string
	): Promise<SandboxPlacement> {
		const placement = await this.entityManager.findOne(SandboxPlacement, {
			sandboxId,
			machineId: machine.id,
			releasedAt: null,
		});
		if (!placement) {
			throw new Error(
				`Sandbox ${sandboxId} has no active placement on Machine ${machine.id}`
			);
		}
		return placement;
	}
}
