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
import type { Machine } from '../../../machine/entities/machine.entity';
import { MachineService } from '../../../machine/services/machine.service';
import { openRevocations } from '../../../machine/utils/machine-revocation.util';
import { DrainingMode } from '../../../settings/enums/draining-mode.enum';
import { SettingsService } from '../../../settings/services/settings.service';
import { DRAINING_MACHINE_CHECK } from '../../constants/draining-machine.constants';
import { WORKLOAD_WORKER_LIMITS } from '../../constants/workload.constants';
import { DrainingMachineEvictionService } from '../../services/draining-machine/draining-machine-eviction.service';
import { DrainingMachineRecoveryService } from '../../services/draining-machine/draining-machine-recovery.service';
import { LostMachineEvictionService } from '../../services/draining-machine/lost-machine-eviction.service';
import { pageAfterCursor } from '../../utils/keyset-batch.util';
import { leavingTerms } from '../../utils/leaving-terms.util';

@Injectable()
export class DrainingMachineManager {
	private readonly logger = new Logger(DrainingMachineManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineService: MachineService,
		private readonly settings: SettingsService,
		private readonly eviction: DrainingMachineEvictionService,
		private readonly recovery: DrainingMachineRecoveryService,
		private readonly lostEviction: LostMachineEvictionService,
		@InjectRedis() private readonly redis: Redis
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async drainingMachineWorkloadsCheck(): Promise<void> {
		const drainingMachines = await this.nextDrainingMachines();
		const { drainingMode, drainingForce } = await this.settings.get();
		const revocations = await openRevocations(
			this.entityManager,
			drainingMachines.map(({ id }) => id)
		);

		await settleSequentially(drainingMachines, async (machine) => {
			const withdrawn = machine.withdrawnAt !== null;
			const terms = leavingTerms(machine, revocations.get(machine.id) ?? null);
			try {
				if (drainingForce || withdrawn) {
					await this.eviction.stopRunningWorkloads(machine, terms);
					await this.eviction.forceStopOverdueWorkloads(machine.id);
				}
				if (drainingMode === DrainingMode.ARCHIVE || withdrawn) {
					await this.eviction.archiveStoppedWorkloads(machine.id);
				} else {
					await this.eviction.migrateStoppedWorkloads(machine);
				}
				if (withdrawn) {
					await this.lostEviction.settle(machine, terms);
					await this.eviction.retireStoppedServices(machine, terms);
				}
				await this.eviction.archiveErroredWorkloads(machine.id);
				await this.recovery.recoverRecoverableWorkloads(machine);
				await this.recovery.retryErroredBackups(machine.id);
			} catch (error) {
				this.logger.error(
					`Error processing draining machine ${machine.id} for sandbox migration`,
					error
				);
			}
		});
	}

	private nextDrainingMachines(): Promise<Machine[]> {
		const { drainingMachineBatchSize } = WORKLOAD_WORKER_LIMITS;
		return pageAfterCursor(
			this.redis,
			DRAINING_MACHINE_CHECK.JOB,
			drainingMachineBatchSize,
			(after) =>
				this.machineService.findDrainingPage(after, drainingMachineBatchSize)
		);
	}
}
