/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { ImageReference } from '../../../common/values/image-reference.value';
import { MachineRegistryCredentialService } from '../../../docker-registry/services/access/machine-registry-credential.service';
import { DockerRegistryLookupService } from '../../../docker-registry/services/docker-registry-lookup.service';
import { DockerRegistrySourceService } from '../../../docker-registry/services/docker-registry-source.service';
import { SnapshotManagerRegistryService } from '../../../docker-registry/services/snapshot-manager-registry.service';
import { registryRepositoryPrefix } from '../../../docker-registry/utils/docker-registry-url.util';
import { OCI_DIGEST_PREFIX } from '../../../machine/constants/machine-snapshot.constants';
import type { SnapshotInfoResult } from '../../../machine/dto/contract/job-result.dto';
import { Machine } from '../../../machine/entities/machine.entity';
import type { Job } from '../../../machine-job/entities/job.entity';
import { JobConflictException } from '../../../machine-job/exceptions/job-conflict.exception';
import { MachineJobDispatchService } from '../../../machine-job/services/machine-job-dispatch.service';
import { OrganizationLimitsService } from '../../../organization/services/organization-limits.service';
import { OrganizationQuotaService } from '../../../organization/services/organization-quota.service';
import { getEffectivePerSandboxLimits } from '../../../organization/utils/sandbox-limits.util';
import { SNAPSHOT_CREATING_STATES } from '../../constants/snapshot.constants';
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

type PublishedImage = Pick<SnapshotInfoResult, 'hash' | 'sizeGB'> &
	Partial<Pick<SnapshotInfoResult, 'entrypoint'>>;

type PreparedDispatch = () => Promise<void>;

export interface PreparedSnapshotStart {
	state: SnapshotState;
	dispatch: PreparedDispatch;
}

@Injectable()
export class SnapshotPublicationService {
	private readonly logger = new Logger(SnapshotPublicationService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly snapshotRepository: SnapshotRepository,
		private readonly registrySources: DockerRegistrySourceService,
		private readonly snapshotManagerRegistry: SnapshotManagerRegistryService,
		private readonly registryLookup: DockerRegistryLookupService,
		private readonly machineJobDispatch: MachineJobDispatchService,
		private readonly registryCredentials: MachineRegistryCredentialService,
		private readonly organizationLimits: OrganizationLimitsService,
		private readonly quotas: OrganizationQuotaService
	) {}

	async prepareStart(
		snapshot: Snapshot,
		machine: Machine
	): Promise<PreparedSnapshotStart> {
		if (snapshot.buildInfo) {
			return {
				state: SnapshotState.BUILDING,
				dispatch: await this.prepareBuild(snapshot, machine),
			};
		}
		return {
			state: SnapshotState.PULLING,
			dispatch: snapshot.ref
				? await this.preparePublish(snapshot, machine)
				: await this.prepareInspect(snapshot, machine),
		};
	}

	private async prepareInspect(
		snapshot: Snapshot,
		machine: Machine
	): Promise<PreparedDispatch> {
		const registry = await this.registrySources.findRegistryByImageName(
			snapshot.imageName,
			snapshot.organizationId ?? undefined
		);
		return () =>
			this.unlessInProgress(() =>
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
		const dispatch = await this.preparePublish(snapshot, machine);
		await dispatch();
	}

	private async preparePublish(
		snapshot: Snapshot,
		machine: Pick<Machine, 'id'>
	): Promise<PreparedDispatch> {
		const { ref, sourceRef, sourceRegistry } =
			await this.publicationSource(snapshot);
		return () =>
			this.unlessInProgress(() =>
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
		const payload = job.payload?.publishSnapshot;
		if (!payload) return true;
		const { sourceRef, sourceRegistry } =
			await this.publicationSource(snapshot);
		const sourceRegistryId = sourceRegistry
			? this.registryCredentials.reference(sourceRegistry).registryId
			: null;
		return (
			sourceRef === payload.sourceRef &&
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

	private async prepareBuild(
		snapshot: Snapshot,
		machine: Machine
	): Promise<PreparedDispatch> {
		const organizationId = snapshot.organizationId;
		const buildInfo = snapshot.buildInfo;
		if (!organizationId || !buildInfo?.dockerfileContent) {
			throw new Error(`Snapshot ${snapshot.id} has no build definition`);
		}
		const sourceRegistries =
			await this.registrySources.getBuildSourceRegistries(organizationId);
		const cacheRegistry =
			this.registrySources.getBuildCacheRegistry(organizationId);
		return () =>
			this.unlessInProgress(() =>
				this.machineJobDispatch.buildSnapshot(
					machine,
					buildInfo,
					organizationId,
					cacheRegistry,
					sourceRegistries.length > 0 ? sourceRegistries : undefined,
					this.snapshotManagerRegistry.internal(),
					true
				)
			);
	}

	private async unlessInProgress(dispatch: () => Promise<void>): Promise<void> {
		try {
			await this.entityManager.transactional(() => dispatch(), {
				propagation: TransactionPropagation.NESTED,
			});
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
			if (image.sizeGB > maximumGiB) {
				return this.reject(
					snapshot,
					OVERSIZED_IMAGE_REASON(image.sizeGB, maximumGiB)
				);
			}
			updateData.size = image.sizeGB;
		}
		return this.snapshotRepository.update(snapshot.id, {
			updateData,
			from: SNAPSHOT_CREATING_STATES,
		});
	}

	private async maximumDiskGiB(
		snapshot: Pick<Snapshot, 'gpu'>,
		organizationId: string
	): Promise<number> {
		const [limits, quota] = await Promise.all([
			this.organizationLimits.get(organizationId),
			this.quotas.find(organizationId),
		]);
		return getEffectivePerSandboxLimits(limits, quota, snapshot.gpu > 0)
			.maxDiskPerSandbox;
	}

	private async reject(snapshot: Snapshot, errorReason: string): Promise<null> {
		await this.snapshotRepository.update(snapshot.id, {
			updateData: { state: SnapshotState.ERROR, errorReason },
			from: SNAPSHOT_CREATING_STATES,
		});
		return null;
	}
}
