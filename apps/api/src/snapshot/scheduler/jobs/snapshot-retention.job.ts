/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import { SNAPSHOT_TARGET_PRUNE_LOCK } from '../../constants/snapshot.constants';
import { SnapshotRetentionManager } from '../../managers/snapshot-retention.manager';

@Injectable()
export class SnapshotRetentionJob {
	constructor(
		private readonly snapshotRetentionManager: SnapshotRetentionManager
	) {}

	@ScheduledJob(CronExpression.EVERY_MINUTE, {
		name: 'prune-machine-snapshot-targets',
		exclusive: {
			key: SNAPSHOT_TARGET_PRUNE_LOCK.KEY,
			leaseSeconds: SNAPSHOT_TARGET_PRUNE_LOCK.TTL_SECONDS,
		},
	})
	pruneTargets(): Promise<void> {
		return this.snapshotRetentionManager.pruneTargets();
	}
}
