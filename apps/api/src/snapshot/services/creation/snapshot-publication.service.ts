/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { fromJsonString } from '@bufbuild/protobuf';
import { Injectable, Logger } from '@nestjs/common';
import {
	PublishSnapshotPayloadSchema,
	type SnapshotInfoResult,
} from '@snapflow/machine-proto';
import { errorMessage } from '../../../common/utils/error/error.util';
import { ImageReference } from '../../../common/values/image-reference.value';
import { MachineRegistryCredentialService } from '../../../docker-registry/services/access/machine-registry-credential.service';
import { DockerRegistryImageCleanupService } from '../../../docker-registry/services/docker-registry-image-cleanup.service';
import { DockerRegistryLookupService } from '../../../docker-registry/services/docker-registry-lookup.service';
import { DockerRegistrySourceService } from '../../../docker-registry/services/docker-registry-source.service';
import { SnapshotManagerRegistryService } from '../../../docker-registry/services/snapshot-manager-registry.service';
import { registryRepositoryPrefix } from '../../../docker-registry/utils/docker-registry-url.util';
import { OCI_DIGEST_PREFIX } from '../../../machine/constants/machine-snapshot.constants';
import { Machine } from '../../../machine/entities/machine.entity';
import type { Job } from '../../../machine-job/entities/job.entity';
import { JobConflictException } from '../../../machine-job/exceptions/job-conflict.exception';
import { MachineJobDispatchService } from '../../../machine-job/services/machine-job-dispatch.service';
import { OrganizationLimitsService } from '../../../organization/services/organization-limits.service';
import { OrganizationQuotaService } from '../../../organization/services/organization-quota.service';
import { getEffectivePerSandboxLimits } from '../../../organization/utils/sandbox-limits.util';
import { Snapshot } from '../../entities/snapshot.entity';
import { SnapshotState } from '../../enums/snapshot-state.enum';
import { SnapshotRepository } from '../../repositories/snapshot.repository';

const SNAPSHOT_IMAGE_PREFIX = 'snapflow-';
const SNAPSHOT_IMAGE_TAG = 'snapflow';
const CONTENT_ADDRESSED_REF = new RegExp(
	`/${SNAPSHOT_IMAGE_PREFIX}([a-f0-9]{64}):${SNAPSHOT_IMAGE_TAG}$`
);
const DIGEST_MISMATCH_REASON =
	'The published image does not match the inspected image; create the snapshot again';
const OVERSIZED_IMAGE_REASON = (sizeGiB: number, maximumGiB: number) =>
	`The image needs ${Math.ceil(sizeGiB)} GiB of disk, more than the ${maximumGiB} GiB allowed per sandbox`;

function digestMismatch(ref: Snapshot['ref'], hash: string): boolean {
	const named = ref ? CONTENT_ADDRESSED_REF.exec(ref)?.[1] : undefined;
	return named !== undefined && named !== hash;
}

type PublishedImage = Pick<SnapshotInfoResult, 'hash' | 'sizeGb'> &
	Partial<Pick<SnapshotInfoResult, 'entrypoint'>>;

@Injectable()
export class SnapshotPublicationService {
	private readonly logger = new Logger(SnapshotPublicationService.name);

	constructor(
		private readonly snapshotRepository: SnapshotRepository,
		private readonly registrySources: DockerRegistrySourceService,
		private readonly snapshotManagerRegistry: SnapshotManagerRegistryService,
		private readonly registryLookup: DockerRegistryLookupService,
		private readonly registryImages: DockerRegistryImageCleanupService,
		private readonly machineJobDispatch: MachineJobDispatchService,
		private readonly registryCredentials: MachineRegistryCredentialService,
		private readonly organizationLimits: OrganizationLimitsService,
		private readonly quotas: OrganizationQuotaService
	) {}

	async inspect(snapshot: Snapshot, machine: Machine): Promise<void> {
		const registry = await this.registrySources.findRegistryByImageName(
			snapshot.imageName,
			snapshot.organizationId ?? undefined
		);
		await this.unlessInProgress(() =>
			this.machineJobDispatch.inspectSnapshotInRegistry(
				machine,
				snapshot,
				ImageReference.parse(snapshot.imageName).toString(),
				registry ?? undefined
			)
		);
	}

	async recordInspection(
		snapshot: Snapshot,
		inspected: PublishedImage
	): Promise<Snapshot | null> {
		const internalRegistry = this.snapshotManagerRegistry.internal();
		return this.record(snapshot, inspected, {
			ref: `${registryRepositoryPrefix(internalRegistry)}/${SNAPSHOT_IMAGE_PREFIX}${inspected.hash}:${SNAPSHOT_IMAGE_TAG}`,
		});
	}

	async publish(
		snapshot: Snapshot,
		machine: Pick<Machine, 'id'>
	): Promise<void> {
		const { ref, sourceRef, sourceRegistry } =
			await this.publicationSource(snapshot);
		await this.unlessInProgress(() =>
			this.machineJobDispatch.publishSnapshot(
				machine,
				sourceRef,
				sourceRegistry ?? undefined,
				ref,
				this.snapshotManagerRegistry.internal()
			)
		);
	}

	async publishesFromSourceOf(
		snapshot: Snapshot,
		job: Pick<Job, 'payload' | 'registrySources'>
	): Promise<boolean> {
		if (!job.payload) return true;
		const { sourceRef, sourceRegistry } =
			await this.publicationSource(snapshot);
		const sourceRegistryId = sourceRegistry
			? this.registryCredentials.reference(sourceRegistry).registryId
			: null;
		return (
			sourceRef ===
				fromJsonString(PublishSnapshotPayloadSchema, job.payload).sourceRef &&
			sourceRegistryId === (job.registrySources?.sourceRegistry ?? null)
		);
	}

	private async publicationSource(snapshot: Snapshot) {
		const ref = snapshot.ref;
		if (!ref) {
			throw new Error(`Snapshot ${snapshot.id} has no published reference`);
		}
		const sourceRef = snapshot.imageName.trim() || ref;
		const sourceRegistry =
			(await this.registrySources.findSourceRegistryBySnapshotImageName(
				sourceRef,
				snapshot.organizationId ?? undefined
			)) ?? (await this.registryLookup.getDefaultDockerHubRegistry());
		return { ref, sourceRef, sourceRegistry };
	}

	async build(snapshot: Snapshot, machine: Machine): Promise<void> {
		const organizationId = snapshot.organizationId;
		const dockerfileContent = snapshot.buildInfo?.dockerfileContent;
		if (!organizationId || !snapshot.buildInfo || !dockerfileContent) {
			throw new Error(`Snapshot ${snapshot.id} has no build definition`);
		}
		const sourceRegistries =
			await this.registrySources.getSourceRegistriesForDockerfile(
				dockerfileContent,
				organizationId
			);
		const buildInfo = snapshot.buildInfo;
		await this.unlessInProgress(() =>
			this.machineJobDispatch.buildSnapshot(
				machine,
				buildInfo,
				organizationId,
				this.registrySources.getBuildCacheRegistry(organizationId),
				sourceRegistries.length > 0 ? sourceRegistries : undefined,
				this.snapshotManagerRegistry.internal(),
				true
			)
		);
	}

	private async unlessInProgress(dispatch: () => Promise<void>): Promise<void> {
		try {
			await dispatch();
		} catch (error) {
			if (!(error instanceof JobConflictException)) throw error;
		}
	}

	async recordPublishedImage(
		snapshot: Snapshot,
		image: PublishedImage
	): Promise<boolean> {
		const recorded = await this.record(snapshot, image, {
			digest: `${OCI_DIGEST_PREFIX}${image.hash}`,
		});
		if (recorded && !snapshot.buildInfo) {
			await this.releasePushedSource(snapshot);
		}
		return recorded !== null;
	}

	private async record(
		snapshot: Snapshot,
		image: PublishedImage,
		identity: Pick<Partial<Snapshot>, 'ref' | 'digest'>
	): Promise<Snapshot | null> {
		if (identity.digest && digestMismatch(snapshot.ref, image.hash)) {
			this.logger.warn(
				`Snapshot ${snapshot.id} was published as ${image.hash}, not as ${snapshot.ref}`
			);
			return this.reject(snapshot, DIGEST_MISMATCH_REASON);
		}
		const updateData: Partial<Snapshot> = {
			...(identity.digest && { digest: identity.digest }),
			...(!snapshot.ref && identity.ref && { ref: identity.ref }),
			...(!snapshot.entrypoint?.length &&
				image.entrypoint?.length && { entrypoint: image.entrypoint }),
		};
		if (snapshot.size == null && snapshot.organizationId) {
			const maximumGiB = await this.maximumDiskGiB(
				snapshot,
				snapshot.organizationId
			);
			if (image.sizeGb > maximumGiB) {
				return this.reject(
					snapshot,
					OVERSIZED_IMAGE_REASON(image.sizeGb, maximumGiB)
				);
			}
			updateData.size = image.sizeGb;
		}
		if (Object.keys(updateData).length === 0) return snapshot;
		return this.snapshotRepository.update(snapshot.id, { updateData });
	}

	private async maximumDiskGiB(
		snapshot: Pick<Snapshot, 'sandboxClass' | 'gpu'>,
		organizationId: string
	): Promise<number> {
		const [limits, quota] = await Promise.all([
			this.organizationLimits.get(organizationId),
			this.quotas.find(organizationId, snapshot.sandboxClass),
		]);
		return getEffectivePerSandboxLimits(limits, quota, snapshot.gpu > 0)
			.maxDiskPerSandbox;
	}

	private async reject(snapshot: Snapshot, errorReason: string): Promise<null> {
		await this.snapshotRepository.update(snapshot.id, {
			updateData: { state: SnapshotState.ERROR, errorReason },
		});
		return null;
	}

	private async releasePushedSource(snapshot: Snapshot): Promise<void> {
		if (!snapshot.organizationId) return;
		try {
			const pushRegistry = this.registrySources.findPushedImageRegistry(
				snapshot.imageName,
				snapshot.organizationId
			);
			if (pushRegistry) {
				await this.registryImages.deleteImageFromRegistry(
					snapshot.imageName,
					pushRegistry
				);
			}
		} catch (error) {
			this.logger.error(
				`Failed to remove pushed image ${snapshot.imageName}: ${errorMessage(error)}`
			);
		}
	}
}
