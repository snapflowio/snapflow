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
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { TrackJobExecution } from '../../common/decorators/track-job-execution.decorator';
import { CoalescingRunner } from '../../common/utils/concurrency/coalescing-runner.util';
import { mapSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { TrackedJobs } from '../../common/utils/concurrency/tracked-jobs.util';
import { SANDBOX_WORKER_LIMITS } from '../constants/sandbox.constants';
import { SandboxEvents } from '../constants/sandbox-events.constants';
import { PLACEMENT_WAITING_STATES } from '../constants/sandbox-state-machine.constants';
import { Sandbox } from '../entities/sandbox.entity';
import { SandboxManager } from './sandbox.manager';

@Injectable()
export class SandboxPlacementWakeListener extends TrackedJobs {
	protected readonly logger = new Logger(SandboxPlacementWakeListener.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxManager: SandboxManager
	) {
		super();
	}

	private readonly wake = new CoalescingRunner(() =>
		this.syncWaitingSandboxes()
	);

	@OnAsyncEvent({ event: SandboxEvents.CAPACITY_RELEASED })
	@TrackJobExecution()
	handleCapacityReleased(): Promise<void> {
		return this.wake.run();
	}

	@IsolatedEntityManagerContext()
	private async syncWaitingSandboxes(): Promise<void> {
		const sandboxes = await this.entityManager.find(
			Sandbox,
			{
				machineId: null,
				state: { $in: PLACEMENT_WAITING_STATES },
				pending: true,
			},
			{
				fields: ['id'],
				orderBy: { createdAt: 'ASC', id: 'ASC' },
				limit: SANDBOX_WORKER_LIMITS.unassignedStateSyncBatchSize,
			}
		);
		await mapSequentially(sandboxes, ({ id }) =>
			this.sandboxManager.syncInstanceState(id)
		);
	}
}
