/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { CreateBuildInfoDto } from '../../../build/dto/create-build-info.dto';
import { generateBuildInfoHash } from '../../../build/entities/build-info.entity';
import { registerBuildInfo } from '../../../build/utils/build-info.util';
import { buildContextObjectKey } from '../../../object-storage/constants/build-context.constants';
import { ObjectStorageService } from '../../../object-storage/services/object-storage.service';
import { SnapshotManagerRegistryService } from '../../../registry/services/snapshot-manager-registry.service';
import { registryRepositoryPrefix } from '../../../registry/utils/registry-prefix.util';
import { Snapshot } from '../../entities/snapshot.entity';
import { SnapshotState } from '../../enums/snapshot-state.enum';
import { imageHeldByReadyMachine } from '../../queries/snapshot-machine-holding.query';
import { SnapshotImageLeaseService } from '../snapshot-image-lease.service';

type BuildRegistration = Readonly<{
	snapshot: Snapshot;
	buildInfo: CreateBuildInfoDto;
}>;

@Injectable()
export class SnapshotBuildRegistrationService {
	constructor(
		private readonly snapshotManagerRegistry: SnapshotManagerRegistryService,
		private readonly objectStorage: ObjectStorageService,
		private readonly images: SnapshotImageLeaseService
	) {}

	holdingImage<Result>(
		organizationId: string,
		{ dockerfileContent, contextHashes }: CreateBuildInfoDto,
		work: () => Promise<Result>
	): Promise<Result> {
		return this.images.holding(
			this.imageRef(
				generateBuildInfoHash(organizationId, dockerfileContent, contextHashes)
			),
			work
		);
	}

	async attachBuild(
		manager: EntityManager,
		{ snapshot, buildInfo }: BuildRegistration
	): Promise<void> {
		const contextHashes = buildInfo.contextHashes ?? [];
		snapshot.buildInfo = await registerBuildInfo(
			manager,
			snapshot.organizationId ?? null,
			buildInfo
		);
		snapshot.ref = this.imageRef(snapshot.buildInfo.snapshotRef);

		if (
			(await imageHeldByReadyMachine(manager, snapshot.ref)) &&
			(await this.ownsBuildContexts(snapshot.organizationId, contextHashes))
		) {
			await this.reuseHeldImage(manager, snapshot);
		}
	}

	private imageRef(snapshotRef: string): string {
		return `${registryRepositoryPrefix(this.snapshotManagerRegistry.internal())}/${snapshotRef}`;
	}

	private async ownsBuildContexts(
		organizationId: string | null | undefined,
		contextHashes: readonly string[]
	): Promise<boolean> {
		if (contextHashes.length === 0) return true;
		if (!organizationId) return false;
		const keys = contextHashes.map((hash) =>
			buildContextObjectKey(organizationId, hash)
		);
		const existing = await this.objectStorage.existingObjects(keys);
		return keys.every((key) => existing.has(key));
	}

	private async reuseHeldImage(
		manager: EntityManager,
		snapshot: Snapshot
	): Promise<void> {
		const existing = await manager.findOne(
			Snapshot,
			{
				ref: snapshot.ref,
				size: { $ne: null },
				state: { $ne: SnapshotState.REMOVING },
			},
			{ fields: ['id', 'size'] }
		);
		if (existing?.size == null) return;
		snapshot.size = existing.size;
		snapshot.state = SnapshotState.ACTIVE;
		snapshot.lastUsedAt = new Date();
	}
}
