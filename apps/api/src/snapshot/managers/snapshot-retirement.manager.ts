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
import {
	HOURS_PER_DAY,
	MINUTES_PER_HOUR,
} from '@snapflow/schemas/common/constants/time.constants';
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { MachineSnapshotTargetService } from '../../machine/services/desired-state/machine-snapshot-target.service';
import { WORKLOAD_WORKER_LIMITS } from '../../workload/constants/workload.constants';
import { Snapshot } from '../entities/snapshot.entity';
import { SnapshotState } from '../enums/snapshot-state.enum';
import {
	settledRemovingSnapshotIds,
	staleActiveSnapshotIds,
} from '../queries/snapshot-maintenance.query';
import { SnapshotRepository } from '../repositories/snapshot.repository';
import { SnapshotImageReleaseService } from '../services/snapshot-image-release.service';

const DEACTIVATION_BATCH_SIZE = 100;
const DEACTIVATION_TIMEOUT_DAYS = 14;
const DEACTIVATION_TIMEOUT_MINUTES =
	DEACTIVATION_TIMEOUT_DAYS * HOURS_PER_DAY * MINUTES_PER_HOUR;

@Injectable()
export class SnapshotRetirementManager {
	private readonly logger = new Logger(SnapshotRetirementManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly snapshotRepository: SnapshotRepository,
		private readonly targets: MachineSnapshotTargetService,
		private readonly imageRelease: SnapshotImageReleaseService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async removeSnapshots(): Promise<void> {
		const snapshots = await this.entityManager.find(
			Snapshot,
			{
				id: {
					$in: await settledRemovingSnapshotIds(
						this.entityManager,
						WORKLOAD_WORKER_LIMITS.snapshotBatchSize
					),
				},
				state: SnapshotState.REMOVING,
			},
			{ orderBy: { createdAt: 'ASC', id: 'ASC' } }
		);
		const releases = await settleSequentially(snapshots, (snapshot) =>
			this.imageRelease.release(snapshot)
		);
		const released: Snapshot[] = [];
		for (const [index, result] of releases.entries()) {
			const snapshot = snapshots[index];
			if (result.status === 'fulfilled') {
				released.push(snapshot);
				continue;
			}
			const reason = `The snapshot image could not be deleted from the registry yet; retrying: ${errorMessage(result.reason)}`;
			this.logger.error(`Snapshot ${snapshot.id}: ${reason}`);
			await this.snapshotRepository.updateNative(snapshot.id, {
				errorReason: reason,
			});
		}
		await this.stopTargetingUnusedRefs(released);
		await this.snapshotRepository.removeManyAndFlush(released);
	}

	@CreateRequestContext()
	async deactivateOldSnapshots(): Promise<void> {
		const snapshots = await this.staleSnapshots();
		const results = await settleSequentially(snapshots, (snapshot) =>
			this.snapshotRepository.update(snapshot.id, {
				updateData: { state: SnapshotState.INACTIVE },
				from: [SnapshotState.ACTIVE],
			})
		);
		const deactivated = snapshots.filter((snapshot, index) => {
			const result = results[index];
			if (result.status === 'rejected') {
				this.logger.warn(
					`Failed to deactivate snapshot ${snapshot.id}: ${errorMessage(result.reason)}`
				);
				return false;
			}
			return result.value !== null;
		});
		await this.stopTargetingUnusedRefs(deactivated);
	}

	private async stopTargetingUnusedRefs(
		snapshots: readonly Snapshot[]
	): Promise<void> {
		const refs = snapshots.flatMap(({ ref }) => (ref ? [ref] : []));
		await this.entityManager.transactional((manager) =>
			this.targets.removeInactiveOrigin(manager, refs)
		);
	}

	private async staleSnapshots(): Promise<Snapshot[]> {
		const ids = await staleActiveSnapshotIds(this.entityManager, {
			idleMinutes: DEACTIVATION_TIMEOUT_MINUTES,
			limit: DEACTIVATION_BATCH_SIZE,
		});
		if (ids.length === 0) return [];
		return this.entityManager.find(Snapshot, { id: { $in: ids } });
	}
}
