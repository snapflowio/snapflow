/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import {
	BUILD_DATA_RETENTION_EXPRESSION,
	BUILD_DATA_RETENTION_JOB,
	BUILD_DATA_RETENTION_LOCK,
	BUILD_IMAGE_RETENTION_EXPRESSION,
	BUILD_IMAGE_RETENTION_JOB,
	BUILD_SETTLEMENT_EXPRESSION,
	BUILD_SETTLEMENT_JOB,
} from '../../constants/build.constants';
import { BuildDataRetentionManager } from '../../managers/build-data-retention.manager';
import { BuildMaintenanceManager } from '../../managers/build-maintenance.manager';

@Injectable()
export class BuildMaintenanceJob {
	constructor(
		private readonly maintenance: BuildMaintenanceManager,
		private readonly dataRetention: BuildDataRetentionManager
	) {}

	@ScheduledJob(BUILD_SETTLEMENT_EXPRESSION, { name: BUILD_SETTLEMENT_JOB })
	settleAbandoned(): Promise<void> {
		return this.maintenance.settleAbandoned();
	}

	@ScheduledJob(BUILD_IMAGE_RETENTION_EXPRESSION, {
		name: BUILD_IMAGE_RETENTION_JOB,
	})
	pruneUnused(): Promise<void> {
		return this.maintenance.pruneUnused();
	}

	@ScheduledJob(BUILD_DATA_RETENTION_EXPRESSION, {
		name: BUILD_DATA_RETENTION_JOB,
		exclusive: {
			key: BUILD_DATA_RETENTION_LOCK.KEY,
			leaseSeconds: BUILD_DATA_RETENTION_LOCK.TTL_SECONDS,
		},
	})
	pruneData(): Promise<void> {
		return this.dataRetention.prune();
	}
}
