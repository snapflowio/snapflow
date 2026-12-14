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
import { DockerRegistryService } from '../../../docker-registry/services/docker-registry.service';
import { DockerRegistryLookupService } from '../../../docker-registry/services/docker-registry-lookup.service';
import type {
	SandboxSpec,
	SandboxSpecSource,
} from '../../../machine/dto/contract/sandbox-spec.dto';
import type { SandboxRuntimeIntent } from '../../../machine/utils/desired-state/sandbox-runtime-intent.util';
import {
	buildSandboxSpec,
	type FencedVolume,
	sandboxNetworkPolicy,
} from '../../../machine/utils/desired-state/sandbox-runtime-spec.util';
import { SnapshotService } from '../../../snapshot/services/snapshot.service';
import { VolumeAttachmentService } from '../../../volume/services/volume-attachment.service';
import { Sandbox } from '../../entities/sandbox.entity';
import { SandboxLifecycle } from '../../enums/sandbox-lifecycle.enum';

const SANDBOX_NAME_LABEL = 'sandboxName';
const SANDBOX_OWNER_LABEL = 'organizationId';

const NO_FENCED_VOLUMES: ReadonlyMap<string, FencedVolume> = new Map();

function fencedVolumesOf(spec: SandboxSpec): ReadonlyMap<string, FencedVolume> {
	return new Map(
		spec.volumes.map((volume) => [
			volume.volumeId,
			{
				name: volume.name,
				sizeGiB: volume.sizeGiB,
				attachmentGeneration: volume.generation,
				fencingToken: volume.fencingToken,
			},
		])
	);
}

interface ResolvedImage {
	ref: string;
	entrypoint: string[];
	registryId: string | null;
}

@Injectable()
export class SandboxRuntimeSpecService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly snapshotService: SnapshotService,
		private readonly dockerRegistryService: DockerRegistryService,
		private readonly registryLookup: DockerRegistryLookupService,
		private readonly volumeAttachmentService: VolumeAttachmentService
	) {}

	async imageIntent(
		sandbox: Sandbox,
		machineId: string
	): Promise<SandboxRuntimeIntent> {
		const image = await this.resolveImage(sandbox);
		return {
			lifecycle: SandboxLifecycle.STARTED,
			spec: await this.buildSpec(sandbox, machineId, {
				image: { ref: image.ref, entrypoint: image.entrypoint },
			}),
			registryId: image.registryId,
		};
	}

	async backupIntent(
		sandbox: Sandbox,
		machineId: string,
		lifecycle: SandboxLifecycle
	): Promise<SandboxRuntimeIntent> {
		if (!sandbox.backupSnapshot || !sandbox.backupRegistryId) {
			throw new Error(`Sandbox ${sandbox.id} has no completed backup artifact`);
		}
		const registry = await this.dockerRegistryService.findOne(
			sandbox.backupRegistryId
		);
		if (!registry) {
			throw new Error(
				`Registry ${sandbox.backupRegistryId} not found for sandbox ${sandbox.id}`
			);
		}
		return {
			lifecycle,
			spec: await this.buildSpec(sandbox, machineId, {
				backup: { ref: sandbox.backupSnapshot },
			}),
			registryId: registry.id,
			restoreFromBackup: sandbox.backupSnapshot,
		};
	}

	async forkIntent(
		sandbox: Sandbox,
		sourceSandboxId: string,
		snapshotDiskGib: number
	): Promise<SandboxRuntimeIntent> {
		return {
			lifecycle: SandboxLifecycle.STARTED,
			spec: buildSandboxSpec({
				sandbox: { ...sandbox, volumes: [] },
				source: { fork: { sourceSandboxId, snapshotDiskGib } },
				fencedVolumes: NO_FENCED_VOLUMES,
				labels: {
					[SANDBOX_OWNER_LABEL]: sandbox.organizationId,
					[SANDBOX_NAME_LABEL]: sandbox.name,
				},
			}),
			registryId: null,
		};
	}

	async currentSpec(sandbox: Sandbox): Promise<SandboxSpec> {
		await this.entityManager.populate(sandbox, ['runtimeSpec']);
		if (!sandbox.runtimeSpec) {
			throw new Error(`Sandbox ${sandbox.id} has no runtime spec`);
		}
		return structuredClone(sandbox.runtimeSpec);
	}

	async patchedSpec(
		sandbox: Sandbox,
		patch: (spec: SandboxSpec) => void
	): Promise<SandboxSpec> {
		const spec = await this.currentSpec(sandbox);
		patch(spec);
		return spec;
	}

	async respecIntent(
		sandbox: Sandbox,
		changes: Partial<Sandbox>
	): Promise<SandboxRuntimeIntent> {
		const current = await this.currentSpec(sandbox);
		const respecified = { ...sandbox, ...changes };
		const image = await this.resolveImage(respecified);
		return {
			lifecycle: SandboxLifecycle.STOPPED,
			spec: buildSandboxSpec({
				sandbox: respecified,
				source: { image: { ref: image.ref, entrypoint: image.entrypoint } },
				fencedVolumes: fencedVolumesOf(current),
				labels: current.labels,
			}),
			registryId: image.registryId,
		};
	}

	async startedIntent(sandbox: Sandbox): Promise<SandboxRuntimeIntent> {
		return {
			lifecycle: SandboxLifecycle.STARTED,
			spec: await this.patchedSpec(sandbox, (current) => {
				current.network = sandboxNetworkPolicy(sandbox);
			}),
		};
	}

	private async buildSpec(
		sandbox: Sandbox,
		machineId: string,
		source: SandboxSpecSource
	): Promise<SandboxSpec> {
		const fencedVolumes = await this.volumeAttachmentService.claimAttachments(
			sandbox.id,
			machineId,
			sandbox.volumes.map((volume) => volume.volumeId)
		);
		return buildSandboxSpec({
			sandbox,
			source,
			fencedVolumes,
			labels: {
				[SANDBOX_OWNER_LABEL]: sandbox.organizationId,
				[SANDBOX_NAME_LABEL]: sandbox.name,
			},
		});
	}

	private async resolveImage(
		sandbox: Pick<
			Sandbox,
			| 'id'
			| 'organizationId'
			| 'snapshot'
			| 'sourceImage'
			| 'buildInfo'
			| 'entrypoint'
		>
	): Promise<ResolvedImage> {
		if (sandbox.buildInfo) {
			return {
				ref: sandbox.buildInfo.snapshotRef,
				entrypoint: sandbox.entrypoint ?? [],
				registryId: null,
			};
		}
		if (sandbox.sourceImage) {
			return {
				ref: sandbox.sourceImage,
				entrypoint: sandbox.entrypoint ?? [],
				registryId: null,
			};
		}
		if (!sandbox.snapshot) {
			throw new Error(`Sandbox ${sandbox.id} has no source image`);
		}
		const snapshot = await this.snapshotService.getSnapshotByName(
			sandbox.snapshot,
			sandbox.organizationId
		);
		if (!snapshot.ref) {
			throw new Error(`Snapshot ${snapshot.id} has not been published`);
		}
		const registry =
			await this.registryLookup.findInternalRegistryBySnapshotRef(snapshot.ref);
		if (!registry) {
			throw new Error(
				`No internal registry found for snapshot ${snapshot.ref}`
			);
		}
		return {
			ref: snapshot.ref,
			entrypoint: sandbox.entrypoint ?? snapshot.entrypoint ?? [],
			registryId: registry.id,
		};
	}
}
