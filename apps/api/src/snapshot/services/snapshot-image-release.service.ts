/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { RegistryImageCleanupService } from '../../registry/services/registry-image-cleanup.service';
import { RegistryLookupService } from '../../registry/services/registry-lookup.service';
import { Snapshot } from '../entities/snapshot.entity';
import { SnapshotState } from '../enums/snapshot-state.enum';
import { SnapshotImageLeaseService } from './snapshot-image-lease.service';

@Injectable()
export class SnapshotImageReleaseService {
	private readonly logger = new Logger(SnapshotImageReleaseService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly images: SnapshotImageLeaseService,
		private readonly registryLookup: RegistryLookupService,
		private readonly registryImages: RegistryImageCleanupService
	) {}

	async release(snapshot: Snapshot): Promise<void> {
		const { ref } = snapshot;
		if (!ref || ref === snapshot.imageName) return;
		const registry =
			this.registryLookup.findPlatformOwnedRegistryBySnapshotRef(ref);
		if (!registry) return;
		await this.images.holding(ref, async () => {
			const sharers = await this.entityManager.count(Snapshot, {
				ref,
				id: { $ne: snapshot.id },
				state: { $ne: SnapshotState.REMOVING },
			});
			if (sharers > 0) {
				this.logger.debug(
					`Keeping image ${ref} of snapshot ${snapshot.id}: ${sharers} other snapshots use it`
				);
				return;
			}
			await this.registryImages.deleteImageFromRegistry(ref, registry);
		});
	}
}
