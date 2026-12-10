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
import { SandboxNetworkLifecycleService } from '../../services/sandbox-network-lifecycle.service';

@Injectable()
export class DestroyedSandboxNetworkJob {
	constructor(
		private readonly sandboxNetworkLifecycle: SandboxNetworkLifecycleService
	) {}

	@ScheduledJob(CronExpression.EVERY_MINUTE, {
		name: 'release-destroyed-sandbox-network',
	})
	releaseDestroyed(): Promise<void> {
		return this.sandboxNetworkLifecycle.releaseDestroyed();
	}
}
