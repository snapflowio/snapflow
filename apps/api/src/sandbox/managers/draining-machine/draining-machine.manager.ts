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
import { InjectRedis } from '@nestjs-modules/ioredis';
import Redis from 'ioredis';
import { settleSequentially } from '../../../common/utils/concurrency/sequential-async.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import type { Machine } from '../../../machine/entities/machine.entity';
import { MachineService } from '../../../machine/services/machine.service';
import { DrainingMode } from '../../../settings/enums/draining-mode.enum';
import { SettingsService } from '../../../settings/services/settings.service';
import { SANDBOX_WORKER_LIMITS } from '../../constants/sandbox.constants';
import { DrainingMachineEvictionService } from '../../services/draining-machine/draining-machine-eviction.service';
import { DrainingMachineRecoveryService } from '../../services/draining-machine/draining-machine-recovery.service';
import { pageAfterCursor } from '../../utils/keyset-batch.util';

const DRAINING_MACHINE_LOCK_KEY = 'draining-machine-sandboxes-check';
const DRAINING_MACHINE_LOCK_TTL_SECONDS = 10 * 60;

@Injectable()
export class DrainingMachineManager {
	private readonly logger = new Logger(DrainingMachineManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineService: MachineService,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly settings: SettingsService,
		private readonly eviction: DrainingMachineEvictionService,
		private readonly recovery: DrainingMachineRecoveryService,
		@InjectRedis() private readonly redis: Redis
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async drainingMachineSandboxesCheck(): Promise<void> {
		await this.redisLockProvider.runExclusive(
			DRAINING_MACHINE_LOCK_KEY,
			DRAINING_MACHINE_LOCK_TTL_SECONDS,
			async () => {
				const drainingMachines = await this.nextDrainingMachines();
				const { drainingMode, drainingForce } = await this.settings.get();

				await settleSequentially(drainingMachines, async (machine) => {
					const withdrawn = machine.withdrawnAt !== null;
					try {
						if (drainingForce || withdrawn) {
							await this.eviction.stopRunningSandboxes(machine.id);
							await this.eviction.forceStopOverdueSandboxes(machine.id);
						}
						if (drainingMode === DrainingMode.ARCHIVE || withdrawn) {
							await this.eviction.archiveStoppedSandboxes(machine.id);
						} else {
							await this.eviction.migrateStoppedSandboxes(machine);
						}
						await this.eviction.archiveErroredSandboxes(machine.id);
						await this.recovery.recoverRecoverableSandboxes(machine);
						await this.recovery.retryErroredBackups(machine.id);
					} catch (error) {
						this.logger.error(
							`Error processing draining machine ${machine.id} for sandbox migration`,
							error
						);
					}
				});
			}
		);
	}

	private nextDrainingMachines(): Promise<Machine[]> {
		const { drainingMachineBatchSize } = SANDBOX_WORKER_LIMITS;
		return pageAfterCursor(
			this.redis,
			DRAINING_MACHINE_LOCK_KEY,
			drainingMachineBatchSize,
			(after) =>
				this.machineService.findDrainingPage(after, drainingMachineBatchSize)
		);
	}
}
