/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	BeforeApplicationShutdown,
	Logger,
	OnApplicationShutdown,
} from '@nestjs/common';
import type { TrackableJobExecutions } from '../../types/trackable-job-executions.types';

export abstract class TrackedJobs
	implements
		TrackableJobExecutions,
		BeforeApplicationShutdown,
		OnApplicationShutdown
{
	activeJobs = new Set<Promise<unknown>>();
	protected abstract readonly logger: Logger;

	beforeApplicationShutdown(): Promise<void> {
		return this.drainActiveJobs();
	}

	onApplicationShutdown(): Promise<void> {
		return this.drainActiveJobs();
	}

	private async drainActiveJobs(): Promise<void> {
		while (this.activeJobs.size > 0) {
			this.logger.log(
				`Waiting for ${this.activeJobs.size} active jobs to finish`
			);
			await Promise.allSettled(this.activeJobs);
		}
	}
}
