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
import { RETENTION_POLICY } from '../../common/constants/retention-policy.constants';
import { SECONDS_PER_MINUTE } from '../../common/constants/time.constants';
import { LogExecution } from '../../common/decorators/log-execution.decorator';
import { TrackJobExecution } from '../../common/decorators/track-job-execution.decorator';
import { TrackedJobs } from '../../common/utils/concurrency/tracked-jobs.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { MACHINE_SNAPSHOT_TARGETS } from '../../machine/constants/machine-snapshot.constants';
import { MachineSnapshotTargetService } from '../../machine/services/desired-state/machine-snapshot-target.service';
import { SnapshotMachine } from '../entities/snapshot-machine.entity';
import {
	decommissionedMachineIdsWithSnapshots,
	staleBuildCacheTargetIds,
	unusedPropagationTargetIds,
} from '../queries/snapshot-maintenance.query';

const RETENTION_LOCK_KEY = 'prune-machine-snapshot-targets-lock';
const RETENTION_LOCK_TTL_MINUTES = 5;
const RETENTION_LOCK_TTL_SECONDS =
	RETENTION_LOCK_TTL_MINUTES * SECONDS_PER_MINUTE;

@Injectable()
export class SnapshotRetentionManager extends TrackedJobs {
	protected readonly logger = new Logger(SnapshotRetentionManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly targets: MachineSnapshotTargetService
	) {
		super();
	}

	get em(): EntityManager {
		return this.entityManager;
	}

	@TrackJobExecution()
	@LogExecution('prune-machine-snapshot-targets')
	@CreateRequestContext()
	async pruneTargets(): Promise<void> {
		await this.redisLockProvider.runExclusive(
			RETENTION_LOCK_KEY,
			RETENTION_LOCK_TTL_SECONDS,
			async () => {
				const removed =
					(await this.removeTargets(
						await unusedPropagationTargetIds(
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
					(await this.removeDecommissioned());
				if (removed > 0) {
					this.logger.debug(`Stopped targeting ${removed} machine snapshots`);
				}
			}
		);
	}

	private async removeTargets(ids: readonly string[]): Promise<number> {
		if (ids.length === 0) return 0;
		return this.entityManager.transactional((manager) =>
			this.targets.remove(manager, { id: { $in: [...ids] } })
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
