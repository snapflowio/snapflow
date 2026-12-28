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
import { OnEvent } from '@nestjs/event-emitter';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { TrackJobExecution } from '../../common/decorators/track-job-execution.decorator';
import { TrackedJobs } from '../../common/utils/concurrency/tracked-jobs.util';
import { WorkloadEvents } from '../../workload/constants/workload-events.constants';
import { WorkloadPersistenceEvents } from '../../workload/constants/workload-persistence-events.constants';
import { Workload } from '../../workload/entities/workload.entity';
import type { WorkloadEvent } from '../../workload/events/workload.event';
import type { WorkloadPersistedEvent } from '../../workload/events/workload-persisted.event';
import { sandboxUsageMode } from '../utils/usage-mode.util';
import { UsageLockService } from './usage-lock.service';
import { UsagePeriodService } from './usage-period.service';

@Injectable()
export class UsageLifecycleService extends TrackedJobs {
	protected readonly logger = new Logger(UsageLifecycleService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly locks: UsageLockService,
		private readonly periods: UsagePeriodService
	) {
		super();
	}

	@OnAsyncEvent({ event: WorkloadPersistenceEvents.CREATED })
	async handleWorkloadPersisted({
		manager,
		workload,
	}: WorkloadPersistedEvent): Promise<void> {
		await this.periods.transition(
			workload,
			sandboxUsageMode(workload),
			manager
		);
	}

	@OnEvent(WorkloadEvents.STATE_UPDATED)
	@OnEvent(WorkloadEvents.DESIRED_STATE_UPDATED)
	@OnEvent(WorkloadEvents.MACHINE_UPDATED)
	@TrackJobExecution()
	@IsolatedEntityManagerContext()
	async handleSandboxUpdate(event: WorkloadEvent): Promise<void> {
		await this.locks.withSandboxLock(event.workload.id, async () => {
			const sandbox = await this.entityManager.findOne(Workload, {
				id: event.workload.id,
			});
			if (sandbox) {
				await this.periods.transition(sandbox, sandboxUsageMode(sandbox));
			}
		});
	}
}
