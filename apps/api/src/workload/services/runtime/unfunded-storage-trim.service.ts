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
import {
	type StoredItem,
	storedDataOverAllowance,
} from '../../../billing/queries/stored-data-over-allowance.query';
import { StoredItemKind } from '../../../billing/queries/stored-parts.query';
import { errorMessage } from '../../../common/utils/error/error.util';
import { RollbackRemovalService } from '../../../deployment/services/rollback-removal.service';
import { SnapshotService } from '../../../snapshot/services/snapshot.service';
import { VolumeBackupRetentionManager } from '../../../volume/managers/volume-backup-retention.manager';
import { WorkloadIdlePolicyManager } from '../../managers/workload-idle-policy.manager';

function idsOf(items: readonly StoredItem[], kind: StoredItemKind): string[] {
	return items.filter((item) => item.kind === kind).map(({ id }) => id);
}

function backupsByVolume(
	items: readonly StoredItem[]
): Map<string, Set<string>> {
	const backups = new Map<string, Set<string>>();
	for (const { id, volumeId } of items) {
		if (!volumeId) continue;
		backups.set(volumeId, (backups.get(volumeId) ?? new Set()).add(id));
	}
	return backups;
}

@Injectable()
export class UnfundedStorageTrimService {
	private readonly logger = new Logger(UnfundedStorageTrimService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly idlePolicy: WorkloadIdlePolicyManager,
		private readonly snapshots: SnapshotService,
		private readonly rollbacks: RollbackRemovalService,
		private readonly volumeBackups: VolumeBackupRetentionManager
	) {}

	async trim(organizationId: string): Promise<void> {
		const manager = this.entityManager.fork();
		const expired = await storedDataOverAllowance(manager, organizationId);
		if (expired.length === 0) return;
		this.logger.log(
			`Deleting ${expired.length} stored items over the free allowance of unfunded organization ${organizationId}`
		);
		await this.idlePolicy.deleteArchives(
			idsOf(expired, StoredItemKind.ARCHIVE)
		);
		await this.rollbacks.remove(manager, {
			id: { $in: idsOf(expired, StoredItemKind.ROLLBACK) },
		});
		for (const id of idsOf(expired, StoredItemKind.SNAPSHOT)) {
			await this.attempt(`snapshot ${id}`, this.snapshots.removeSnapshot(id));
		}
		for (const [volumeId, artifactIds] of backupsByVolume(expired)) {
			await this.attempt(
				`backups of volume ${volumeId}`,
				this.volumeBackups.pruneVolume(volumeId, artifactIds)
			);
		}
	}

	private async attempt(item: string, deletion: Promise<void>): Promise<void> {
		try {
			await deletion;
		} catch (error) {
			this.logger.warn(
				`Could not delete unfunded ${item}: ${errorMessage(error)}`
			);
		}
	}
}
