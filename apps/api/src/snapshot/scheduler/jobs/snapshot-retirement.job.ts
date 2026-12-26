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
import {
	SNAPSHOT_CLEANUP_LOCK,
	SNAPSHOT_DEACTIVATION_LOCK,
} from '../../constants/snapshot.constants';
import { SnapshotRetirementManager } from '../../managers/snapshot-retirement.manager';

@Injectable()
export class SnapshotRetirementJob {
	constructor(
		private readonly snapshotRetirementManager: SnapshotRetirementManager
	) {}

	@ScheduledJob(CronExpression.EVERY_10_SECONDS, {
		name: 'check-snapshot-cleanup',
		exclusive: {
			key: SNAPSHOT_CLEANUP_LOCK.KEY,
			leaseSeconds: SNAPSHOT_CLEANUP_LOCK.TTL_SECONDS,
		},
	})
	removeSnapshots(): Promise<void> {
		return this.snapshotRetirementManager.removeSnapshots();
	}

	@ScheduledJob(CronExpression.EVERY_10_MINUTES, {
		name: 'deactivate-old-snapshots',
		exclusive: {
			key: SNAPSHOT_DEACTIVATION_LOCK.KEY,
			leaseSeconds: SNAPSHOT_DEACTIVATION_LOCK.TTL_SECONDS,
		},
	})
	deactivateOldSnapshots(): Promise<void> {
		return this.snapshotRetirementManager.deactivateOldSnapshots();
	}
}
