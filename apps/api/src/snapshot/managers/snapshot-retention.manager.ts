/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { RETENTION_POLICY } from '../../common/constants/retention-policy.constants';
import { addMilliseconds } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { MACHINE_SNAPSHOT_TARGETS } from '../../machine/constants/machine-snapshot.constants';
import { MachineSnapshotTargetReason } from '../../machine/enums/machine-snapshot-target-reason.enum';
import { MachineSnapshotTargetService } from '../../machine/services/desired-state/machine-snapshot-target.service';
import { SnapshotMachine } from '../entities/snapshot-machine.entity';
import {
	decommissionedMachineIdsWithSnapshots,
	staleBuildCacheTargetIds,
	unusedOriginTargetIds,
} from '../queries/snapshot-maintenance.query';

@Injectable()
export class SnapshotRetentionManager {
	private readonly logger = new Logger(SnapshotRetentionManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly targets: MachineSnapshotTargetService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async pruneTargets(): Promise<void> {
		const removed =
			(await this.removeTargets(
				await unusedOriginTargetIds(
					this.entityManager,
					MACHINE_SNAPSHOT_TARGETS.retentionBatchSize
				)
			)) +
			(await this.removeTargets(
				await staleBuildCacheTargetIds(this.entityManager, {
					idleDays: RETENTION_POLICY.buildCacheIdleDays,
					limit: MACHINE_SNAPSHOT_TARGETS.retentionBatchSize,
				})
			)) +
			(await this.removeAbandonedRollouts()) +
			(await this.removeDecommissioned());
		if (removed > 0) {
			this.logger.debug(`Stopped targeting ${removed} machine snapshots`);
		}
	}

	private async removeTargets(ids: readonly string[]): Promise<number> {
		if (ids.length === 0) return 0;
		return this.entityManager.transactional((manager) =>
			this.targets.remove(manager, { id: { $in: [...ids] } })
		);
	}

	private async removeAbandonedRollouts(): Promise<number> {
		const now = await databaseNow(this.entityManager);
		return this.entityManager.transactional((manager) =>
			this.targets.remove(manager, {
				reason: MachineSnapshotTargetReason.ROLLOUT,
				createdAt: {
					$lt: addMilliseconds(
						now,
						-RETENTION_POLICY.rolloutImageHours * MILLISECONDS_PER_HOUR
					),
				},
			})
		);
	}

	private async removeDecommissioned(): Promise<number> {
		const machineIds = await decommissionedMachineIdsWithSnapshots(
			this.entityManager,
			MACHINE_SNAPSHOT_TARGETS.retentionBatchSize
		);
		if (machineIds.length === 0) return 0;
		return this.entityManager.transactional(async (manager) => {
			await manager.nativeDelete(SnapshotMachine, {
				machineId: { $in: machineIds },
			});
			return this.targets.remove(manager, { machineId: { $in: machineIds } });
		});
	}
}
