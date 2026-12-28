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
import { canonicalJsonDigest } from '../../../common/utils/canonical-json.util';
import { RegistryService } from '../../../registry/services/registry.service';
import { RegistryLookupService } from '../../../registry/services/registry-lookup.service';
import { SnapshotService } from '../../../snapshot/services/snapshot.service';
import { VolumeAttachmentService } from '../../../volume/services/volume-attachment.service';
import { Workload } from '../../entities/workload.entity';
import { WorkloadLifecycle } from '../../enums/workload-lifecycle.enum';
import { WorkloadOwnerKind } from '../../enums/workload-owner-kind.enum';
import type { ImageRegistries } from '../../types/image-registries.types';
import type { WorkloadRuntimeIntent } from '../../utils/runtime/workload-runtime-intent.util';
import {
	buildWorkloadSpec,
	type FencedVolume,
	type WorkloadPodSource,
	type WorkloadSpecSource,
	type WorkloadSpecTemplate,
	workloadNetworkPolicy,
} from '../../utils/runtime/workload-runtime-spec.util';

const WORKLOAD_NAME_LABEL = 'workloadName';
const WORKLOAD_OWNER_LABEL = 'organizationId';

const REBUILDABLE_FROM: Readonly<
	Record<'image' | 'backup', ReadonlySet<WorkloadOwnerKind>>
> = {
	image: new Set([WorkloadOwnerKind.SANDBOX, WorkloadOwnerKind.SPOT_CHECK]),
	backup: new Set([WorkloadOwnerKind.SANDBOX]),
};
const NO_FENCED_VOLUMES: ReadonlyMap<string, FencedVolume> = new Map();

interface ResolvedImage {
	ref: string;
	entrypoint: string[];
	registries: ImageRegistries;
}

function assertRebuildable(
	{ id, ownerKind }: Workload,
	source: keyof typeof REBUILDABLE_FROM
): void {
	if (REBUILDABLE_FROM[source].has(ownerKind)) return;
	throw new Error(
		`Workload ${id} of owner kind ${ownerKind} cannot be rebuilt from ${source} alone`
	);
}

@Injectable()
export class WorkloadRuntimeSpecService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly snapshotService: SnapshotService,
		private readonly registries: RegistryService,
		private readonly registryLookup: RegistryLookupService,
		private readonly volumeAttachmentService: VolumeAttachmentService
	) {}

	async imageIntent(
		workload: Workload,
		machineId: string
	): Promise<WorkloadRuntimeIntent> {
		assertRebuildable(workload, 'image');
		const image = await this.resolveImage(workload);
		return {
			lifecycle: WorkloadLifecycle.STARTED,
			spec: await this.buildSpec(workload, machineId, {
				image: { ref: image.ref, entrypoint: image.entrypoint },
			}),
			registries: image.registries,
		};
	}

	async podIntent(
		workload: Workload,
		machineId: string,
		pod: WorkloadPodSource,
		registries: ImageRegistries
	): Promise<WorkloadRuntimeIntent> {
		return {
			lifecycle: WorkloadLifecycle.STARTED,
			spec: await this.buildSpec(workload, machineId, { pod }),
			registries,
		};
	}

	async backupIntent(
		workload: Workload,
		machineId: string,
		lifecycle: WorkloadLifecycle
	): Promise<WorkloadRuntimeIntent> {
		assertRebuildable(workload, 'backup');
		if (!workload.backupSnapshot || !workload.backupRegistryId) {
			throw new Error(
				`Workload ${workload.id} has no completed backup artifact`
			);
		}
		const registry = await this.registries.findOne(workload.backupRegistryId);
		if (!registry) {
			throw new Error(
				`Registry ${workload.backupRegistryId} not found for workload ${workload.id}`
			);
		}
		return {
			lifecycle,
			spec: await this.buildSpec(workload, machineId, {
				backup: { ref: workload.backupSnapshot },
			}),
			registries: { [workload.backupSnapshot]: registry.id },
			restoreFromBackup: workload.backupSnapshot,
		};
	}

	async forkIntent(
		workload: Workload,
		sourceWorkloadId: string,
		snapshotDiskGib: number
	): Promise<WorkloadRuntimeIntent> {
		return {
			lifecycle: WorkloadLifecycle.STARTED,
			spec: buildWorkloadSpec({
				workload: { ...workload, volumes: [] },
				source: { fork: { sourceWorkloadId, snapshotDiskGib } },
				fencedVolumes: NO_FENCED_VOLUMES,
				labels: {
					[WORKLOAD_OWNER_LABEL]: workload.organizationId,
					[WORKLOAD_NAME_LABEL]: workload.name,
				},
			}),
			registries: {},
		};
	}

	async deliversNetworkPolicy(workload: Workload): Promise<boolean> {
		const { runtimeSpec } = await this.entityManager
			.fork()
			.findOneOrFail(
				Workload,
				{ id: workload.id },
				{ fields: ['runtimeSpec'] }
			);
		if (!runtimeSpec) {
			throw new Error(`Workload ${workload.id} has no runtime spec`);
		}
		return (
			canonicalJsonDigest(runtimeSpec.network) ===
			canonicalJsonDigest(workloadNetworkPolicy(workload))
		);
	}

	private async buildSpec(
		workload: Workload,
		machineId: string,
		source: WorkloadSpecSource
	): Promise<WorkloadSpecTemplate> {
		const fencedVolumes = await this.volumeAttachmentService.claimAttachments(
			workload.id,
			machineId,
			workload.volumes.map((volume) => volume.volumeId)
		);
		return buildWorkloadSpec({
			workload,
			source,
			fencedVolumes,
			labels: {
				[WORKLOAD_OWNER_LABEL]: workload.organizationId,
				[WORKLOAD_NAME_LABEL]: workload.name,
			},
		});
	}

	private async resolveImage(
		workload: Pick<
			Workload,
			| 'id'
			| 'organizationId'
			| 'snapshot'
			| 'sourceImage'
			| 'buildInfo'
			| 'entrypoint'
		>
	): Promise<ResolvedImage> {
		if (workload.buildInfo) {
			return {
				ref: workload.buildInfo.snapshotRef,
				entrypoint: workload.entrypoint ?? [],
				registries: {},
			};
		}
		if (workload.sourceImage) {
			return {
				ref: workload.sourceImage,
				entrypoint: workload.entrypoint ?? [],
				registries: {},
			};
		}
		if (!workload.snapshot) {
			throw new Error(`Workload ${workload.id} has no source image`);
		}
		const snapshot = await this.snapshotService.getSnapshotByName(
			workload.snapshot,
			workload.organizationId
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
			entrypoint: workload.entrypoint ?? snapshot.entrypoint ?? [],
			registries: { [snapshot.ref]: registry.id },
		};
	}
}
