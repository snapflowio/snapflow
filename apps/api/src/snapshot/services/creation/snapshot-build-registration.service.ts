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
import { SNAPSHOT_IMAGE_REF_LOCK_NAMESPACE } from '../../../common/constants/advisory-lock.constants';
import { SnapshotManagerRegistryService } from '../../../docker-registry/services/snapshot-manager-registry.service';
import { registryRepositoryPrefix } from '../../../docker-registry/utils/docker-registry-url.util';
import { lockAdvisoryKey } from '../../../infra/database/utils/advisory-lock.util';
import { buildContextObjectKey } from '../../../object-storage/constants/build-context.constants';
import { ObjectStorageService } from '../../../object-storage/services/object-storage.service';
import type { CreateBuildInfoDto } from '../../dto/create-build-info.dto';
import {
	BuildInfo,
	generateBuildInfoHash as generateBuildSnapshotRef,
} from '../../entities/build-info.entity';
import { Snapshot } from '../../entities/snapshot.entity';
import { SnapshotState } from '../../enums/snapshot-state.enum';
import { imageHeldByReadyMachine } from '../../queries/snapshot-machine-holding.query';

type BuildRegistration = Readonly<{
	snapshot: Snapshot;
	buildInfo: CreateBuildInfoDto;
}>;

@Injectable()
export class SnapshotBuildRegistrationService {
	constructor(
		private readonly snapshotManagerRegistry: SnapshotManagerRegistryService,
		private readonly objectStorage: ObjectStorageService
	) {}

	async attachBuild(
		manager: EntityManager,
		{ snapshot, buildInfo }: BuildRegistration
	): Promise<void> {
		const contextHashes = buildInfo.contextHashes ?? [];
		const snapshotRef = generateBuildSnapshotRef(
			snapshot.organizationId ?? null,
			buildInfo.dockerfileContent,
			contextHashes
		);
		const now = new Date();
		snapshot.buildInfo = await manager.upsert(
			BuildInfo,
			{
				snapshotRef,
				dockerfileContent: buildInfo.dockerfileContent,
				contextHashes: buildInfo.contextHashes ?? null,
				lastUsedAt: now,
				createdAt: now,
				updatedAt: now,
			},
			{
				onConflictFields: ['snapshotRef'],
				onConflictMergeFields: ['lastUsedAt', 'updatedAt'],
			}
		);
		snapshot.ref = `${registryRepositoryPrefix(this.snapshotManagerRegistry.internal())}/${snapshotRef}`;
		await lockAdvisoryKey(
			manager,
			snapshot.ref,
			SNAPSHOT_IMAGE_REF_LOCK_NAMESPACE
		);

		if (
			(await imageHeldByReadyMachine(manager, snapshot.ref)) &&
			(await this.ownsBuildContexts(snapshot.organizationId, contextHashes))
		) {
			await this.reuseHeldImage(manager, snapshot);
		}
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
