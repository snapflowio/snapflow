/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { forEachConcurrently } from '../../../common/utils/concurrency/for-each-concurrently.util';
import { addMinutes } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import {
	SPOT_CHECK,
	SPOT_CHECK_ABORT,
} from '../../constants/spot-check.constants';
import { MachineSpotCheck } from '../../entities/machine-spot-check.entity';
import { SpotCheckState } from '../../enums/spot-check-state.enum';
import { abortedSpotCheck } from '../../utils/spot-check/spot-check-outcome.util';
import { SpotCheckCompletionService } from './spot-check-completion.service';
import { SpotCheckLaunchService } from './spot-check-launch.service';
import { SpotCheckRunService } from './spot-check-run.service';
import { SpotCheckSchedulerService } from './spot-check-scheduler.service';

@Injectable()
export class SpotCheckExecutorService {
	private readonly logger = new Logger(SpotCheckExecutorService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly scheduler: SpotCheckSchedulerService,
		private readonly launches: SpotCheckLaunchService,
		private readonly runs: SpotCheckRunService,
		private readonly completion: SpotCheckCompletionService,
		private readonly locks: RedisLockProvider
	) {}

	async execute(): Promise<void> {
		await RequestContext.create(this.entityManager, async () => {
			const now = await databaseNow(this.entityManager);
			await this.locks.runExclusive(
				SPOT_CHECK.LAUNCH_LOCK_KEY,
				SPOT_CHECK.LOCK_TTL_SECONDS,
				() => this.launchAndCleanUp(now)
			);
			const running = await this.entityManager.find(
				MachineSpotCheck,
				{ state: SpotCheckState.RUNNING },
				{ orderBy: { startedAt: 'ASC' } }
			);
			await forEachConcurrently(running, SPOT_CHECK.BATCH_SIZE, (check) =>
				RequestContext.create(this.entityManager, () =>
					this.progress(check, now)
				)
			);
		});
	}

	private async launchAndCleanUp(now: Date): Promise<void> {
		if (!(await this.scheduler.budgetReached(this.entityManager, now))) {
			await this.launches.launchDue(now);
		}
		const organizationId =
			this.config.get('machines.spotCheck')?.organizationId;
		if (organizationId) {
			await this.completion.destroyOrphanedSandboxes(organizationId);
		}
	}

	private async progress(check: MachineSpotCheck, now: Date): Promise<void> {
		try {
			await this.locks.runExclusive(
				lockKey(check),
				SPOT_CHECK.LOCK_TTL_SECONDS,
				() => this.runs.progress(check.id)
			);
		} catch (error) {
			this.logger.error(`Spot check ${check.id} could not progress`, error);
			await this.abortExpired(check, now);
		}
	}

	private async abortExpired(
		check: MachineSpotCheck,
		now: Date
	): Promise<void> {
		if (
			!check.startedAt ||
			addMinutes(check.startedAt, SPOT_CHECK.CHALLENGE_TTL_MINUTES) > now
		) {
			return;
		}
		try {
			await this.locks.runExclusive(
				lockKey(check),
				SPOT_CHECK.LOCK_TTL_SECONDS,
				() =>
					this.completion.finish(
						check,
						abortedSpotCheck(SPOT_CHECK_ABORT.PROGRESS_FAILED)
					)
			);
		} catch (error) {
			this.logger.error(
				`Spot check ${check.id} could not be aborted after its challenge expired`,
				error
			);
		}
	}
}

function lockKey(check: MachineSpotCheck): string {
	return `${SPOT_CHECK.LOCK_KEY_PREFIX}${check.id}`;
}
