/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { BYTES_PER_GIB } from '@snapflow/schemas/common/constants/byte.constants';
import { BUILD_REPOSITORY_NAMESPACE } from '../../build/constants/build.constants';
import { Build } from '../../build/entities/build.entity';
import { BuildStatus } from '../../build/enums/build-status.enum';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { Job } from '../../machine-job/entities/job.entity';
import { JobStatus } from '../../machine-job/enums/job-status.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';
import { JobService } from '../../machine-job/services/job.service';
import { RegistryImageService } from '../../registry/services/registry-image.service';
import { RegistryImageCleanupService } from '../../registry/services/registry-image-cleanup.service';
import { SnapshotManagerRegistryService } from '../../registry/services/snapshot-manager-registry.service';
import { registryRepositoryPrefix } from '../../registry/utils/registry-prefix.util';
import {
	ROLLBACK_COPY_WITHDRAWN_REASON,
	ROLLBACK_IMAGE_DIGEST_ALGORITHM,
	ROLLBACK_IMAGE_LOCK,
	ROLLBACK_REPOSITORY_NAMESPACE,
} from '../constants/deployment.constants';
import type { Rollback } from '../entities/rollback.entity';
import { DEPLOYMENT_ERRORS } from '../exceptions/deployment.exception';

type RollbackImages = Pick<Rollback, 'id' | 'organizationId' | 'images'>;

export interface RollbackImageCopy {
	source: string;
	repository: string;
	destination: string;
}

export interface StoredImage {
	ref: string;
	sizeGiB: number;
}

@Injectable()
export class RollbackImageService {
	constructor(
		private readonly jobs: JobService,
		private readonly platformRegistry: SnapshotManagerRegistryService,
		private readonly registryImages: RegistryImageCleanupService,
		private readonly storedImages: RegistryImageService,
		private readonly locks: RedisLockProvider
	) {}

	async exclusively(
		organizationId: string,
		task: () => Promise<void>
	): Promise<void> {
		const lease = await this.locks.acquire(
			`${ROLLBACK_IMAGE_LOCK.KEY_PREFIX}${organizationId}`,
			ROLLBACK_IMAGE_LOCK.TTL_SECONDS,
			ROLLBACK_IMAGE_LOCK.WAIT_MILLISECONDS
		);
		await this.locks.holding(lease, task);
	}

	async imageSizes(
		manager: EntityManager,
		{ organizationId, images }: Omit<RollbackImages, 'id'>
	): Promise<Record<string, number>> {
		const sizes: Record<string, number> = {};
		for (const ref of new Set(Object.values(images))) {
			sizes[ref] = this.isBuilt(ref)
				? await this.builtSize(manager, organizationId, ref)
				: 0;
		}
		return sizes;
	}

	storedRegistries(images: Rollback['images']): Record<string, string> {
		const { id } = this.platformRegistry.internal();
		return Object.fromEntries(
			Object.values(images)
				.filter((ref) => this.isStored(ref))
				.map((ref) => [ref, id])
		);
	}

	pendingCopies({
		id,
		organizationId,
		images,
	}: RollbackImages): RollbackImageCopy[] {
		const copies = new Map<string, RollbackImageCopy>();
		for (const [container, source] of Object.entries(images)) {
			if (this.isStored(source) || copies.has(source)) continue;
			const repository = `${this.namespace(ROLLBACK_REPOSITORY_NAMESPACE)}${organizationId}/${container}`;
			copies.set(source, {
				source,
				repository,
				destination: `${repository}:${id}`,
			});
		}
		return [...copies.values()];
	}

	copyJobs(
		manager: EntityManager,
		{ destination }: RollbackImageCopy
	): Promise<Job[]> {
		return manager.find(
			Job,
			{ resourceType: ResourceType.SNAPSHOT, resourceId: destination },
			{ orderBy: { createdAt: 'desc' } }
		);
	}

	async storedCopy(
		copy: RollbackImageCopy,
		jobs: readonly Job[]
	): Promise<StoredImage | null> {
		for (const ref of this.copiedRefs(copy, jobs)) {
			const sizeGiB = await this.storedSizeGiB(ref);
			if (sizeGiB !== null) return { ref, sizeGiB };
		}
		return null;
	}

	private copiedRefs(
		{ repository }: RollbackImageCopy,
		jobs: readonly Job[]
	): string[] {
		return jobs.flatMap(({ status, resultMetadata }) => {
			const hash = resultMetadata?.publishSnapshot?.hash;
			return status === JobStatus.COMPLETED && hash
				? [`${repository}@${ROLLBACK_IMAGE_DIGEST_ALGORITHM}:${hash}`]
				: [];
		});
	}

	private async storedSizeGiB(ref: string): Promise<number | null> {
		const bytes = await this.storedImages.storedBytes(
			ref,
			this.platformRegistry.internal()
		);
		return bytes === null ? null : bytes / BYTES_PER_GIB;
	}

	async withdrawCopies(
		manager: EntityManager,
		rollback: RollbackImages
	): Promise<string[] | null> {
		const stored: string[] = [];
		let unfinished = false;
		for (const copy of this.pendingCopies(rollback)) {
			const jobs = await this.copyJobs(manager, copy);
			for (const job of jobs) {
				if (job.status === JobStatus.PENDING) await this.cancel(manager, job);
				unfinished ||= job.completedAt === null;
			}
			stored.push(...this.copiedRefs(copy, jobs));
		}
		return unfinished ? null : stored;
	}

	isCopy(ref: string): boolean {
		return ref.startsWith(this.namespace(ROLLBACK_REPOSITORY_NAMESPACE));
	}

	delete(ref: string): Promise<void> {
		return this.registryImages.deleteImageFromRegistry(
			ref,
			this.platformRegistry.internal()
		);
	}

	private cancel(manager: EntityManager, { id }: Job): Promise<void> {
		return manager.transactional(async (transaction) => {
			const pending = await transaction.findOne(
				Job,
				{ id, status: JobStatus.PENDING },
				{ lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true }
			);
			if (pending) {
				await this.jobs.cancel(transaction, id, ROLLBACK_COPY_WITHDRAWN_REASON);
			}
		});
	}

	private async builtSize(
		manager: EntityManager,
		organizationId: string,
		ref: string
	): Promise<number> {
		const [repository, digest] = ref.split('@');
		const build =
			repository &&
			digest &&
			(await manager.findOne(Build, {
				organizationId,
				repository,
				digest,
				status: BuildStatus.COMPLETED,
			}));
		const sizeGiB = build ? await this.storedSizeGiB(ref) : null;
		if (sizeGiB === null) throw DEPLOYMENT_ERRORS.rollbackImageMissing(ref);
		return sizeGiB;
	}

	private isStored(ref: string): boolean {
		return this.isBuilt(ref) || this.isCopy(ref);
	}

	private isBuilt(ref: string): boolean {
		return ref.startsWith(this.namespace(BUILD_REPOSITORY_NAMESPACE));
	}

	private namespace(name: string): string {
		return `${registryRepositoryPrefix(this.platformRegistry.internal())}/${name}/`;
	}
}
