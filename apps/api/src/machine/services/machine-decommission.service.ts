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
import { InjectRedis } from '@nestjs-modules/ioredis';
import Redis from 'ioredis';
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { incrementInSlidingWindow } from '../../infra/redis/utils/redis-window-counter.util';
import { SANDBOX_WORKER_LIMITS } from '../../sandbox/constants/sandbox.constants';
import { retiringVolumeCounts } from '../../volume/queries/volume-retirement.query';
import { MACHINE_DECOMMISSION_CHECK } from '../constants/machine.constants';
import { activeSandboxCounts } from '../queries/machine-active-sandbox-count.query';
import { MachineService } from './machine.service';
import { MachineAdministrationService } from './machine-administration.service';

@Injectable()
export class MachineDecommissionService {
	private readonly logger = new Logger(MachineDecommissionService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly machineService: MachineService,
		private readonly machineAdministration: MachineAdministrationService,
		@InjectRedis()
		private readonly redis: Redis
	) {}

	async handleCheckDecommissionMachines() {
		await RequestContext.create(this.entityManager, async () => {
			await this.redisLockProvider.runExclusive(
				MACHINE_DECOMMISSION_CHECK.JOB_NAME,
				MACHINE_DECOMMISSION_CHECK.LOCK_TTL_SECONDS,
				() => this.checkWithdrawnPage()
			);
		});
	}

	private async checkWithdrawnPage(): Promise<void> {
		const afterId = await this.redis.get(MACHINE_DECOMMISSION_CHECK.CURSOR_KEY);
		const withdrawnMachines = await this.machineService.findWithdrawnPage(
			afterId,
			SANDBOX_WORKER_LIMITS.machineDecommissionBatchSize
		);
		const lastMachine = withdrawnMachines.at(-1);
		if (!lastMachine) {
			await this.redis.del(MACHINE_DECOMMISSION_CHECK.CURSOR_KEY);
			return;
		}
		await this.redis.set(MACHINE_DECOMMISSION_CHECK.CURSOR_KEY, lastMachine.id);
		const machineIds = withdrawnMachines.map((machine) => machine.id);
		const sandboxCounts = await activeSandboxCounts(
			this.entityManager,
			machineIds
		);
		const volumeCounts = await retiringVolumeCounts(
			this.entityManager,
			machineIds
		);
		this.logger.debug(`Checking ${machineIds.length} withdrawn machines`);
		await settleSequentially(machineIds, async (machineId) => {
			try {
				await this.evaluateDrainingMachine(
					machineId,
					sandboxCounts.get(machineId) ?? 0,
					volumeCounts.get(machineId) ?? 0
				);
			} catch (error) {
				this.logger.error(
					`Error checking withdrawn machine ${machineId}`,
					error
				);
			}
		});
	}

	private async evaluateDrainingMachine(
		machineId: string,
		activeSandboxCount: number,
		retiringVolumeCount: number
	): Promise<void> {
		const checkKey = `${MACHINE_DECOMMISSION_CHECK.DRAINING_CHECK_KEY_PREFIX}${machineId}`;
		if (activeSandboxCount > 0) {
			await this.redis.del(checkKey);
			this.logger.debug(
				`Machine ${machineId} still has ${activeSandboxCount} sandboxes not destroyed, reset its draining checks`
			);
			return;
		}
		if (retiringVolumeCount > 0) {
			await this.redis.del(checkKey);
			this.logger.debug(
				`Machine ${machineId} is online and still holds ${retiringVolumeCount} volumes without a final backup, reset its draining checks`
			);
			return;
		}
		const passedChecks = await incrementInSlidingWindow(
			this.redis,
			checkKey,
			MACHINE_DECOMMISSION_CHECK.DRAINING_CHECK_TTL_SECONDS
		);
		if (passedChecks < MACHINE_DECOMMISSION_CHECK.DRAINING_CHECKS_REQUIRED) {
			this.logger.debug(
				`Machine ${machineId} draining check passed (${passedChecks}/${MACHINE_DECOMMISSION_CHECK.DRAINING_CHECKS_REQUIRED})`
			);
			return;
		}
		const decommissioned =
			await this.machineAdministration.decommission(machineId);
		await this.redis.del(checkKey);
		if (!decommissioned) {
			this.logger.debug(
				`Machine ${machineId} changed before its decommission, skipped it`
			);
			return;
		}
		this.logger.log(
			`Machine ${machineId} decommissioned after ${MACHINE_DECOMMISSION_CHECK.DRAINING_CHECKS_REQUIRED} successful draining checks`
		);
	}
}
