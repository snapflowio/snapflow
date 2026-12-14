/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, QueryOrder, RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import {
	addMilliseconds,
	millisecondsBetween,
} from '../../common/utils/time.util';
import { ControlWakeService } from '../../infra/control-wake/services/control-wake.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { MachineMarketplaceService } from '../../marketplace/services/machine-marketplace.service';
import { SANDBOX_WORKER_LIMITS } from '../../sandbox/constants/sandbox.constants';
import { SettingsService } from '../../settings/services/settings.service';
import {
	MACHINE_HEALTH_CHECK,
	MACHINE_HEALTH_STALE_THRESHOLD_MS,
} from '../constants/machine.constants';
import type {
	MachineHealthcheckDto,
	MachineServiceHealthDto,
} from '../dto/machine-health.dto';
import { Machine } from '../entities/machine.entity';
import { MachineHealthGap } from '../entities/machine-health-gap.entity';
import type { MachineSession } from '../entities/machine-session.entity';
import { MachineState } from '../enums/machine-state.enum';
import {
	isMachineDraining,
	wakeSettlementOnDrainingChange,
} from '../utils/machine-draining.util';
import { recoveredHealthGap } from '../utils/machine-health-gap.util';
import {
	machineHealthUpdate,
	unhealthyServices,
} from '../utils/machine-health-update.util';
import { staleMachineFilter } from '../utils/machine-staleness.util';
import { MachineSessionService } from './connection/machine-session.service';

@Injectable()
export class MachineHealthService {
	private readonly logger = new Logger(MachineHealthService.name);
	private readonly serviceStartTime = new Date();

	constructor(
		private readonly entityManager: EntityManager,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly machines: MachineMarketplaceService,
		private readonly settings: SettingsService,
		private readonly machineSessions: MachineSessionService,
		private readonly wakes: ControlWakeService
	) {}

	async updateMachineHealth(
		machineId: string,
		session: Pick<MachineSession, 'id'>,
		healthcheck: MachineHealthcheckDto
	): Promise<void> {
		await this.entityManager.transactional(async (manager) => {
			const observedAt = await databaseNow(manager);
			const machine = await manager.findOne(
				Machine,
				{ id: machineId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true }
			);
			if (!machine) {
				this.logger.error(
					`Machine ${machineId} not found when trying to update health`
				);
				return;
			}
			if (machine.state === MachineState.DECOMMISSIONED) {
				this.logger.debug(
					`Machine ${machineId} is decommissioned, not updating health`
				);
				return;
			}
			await this.machineSessions.assertCurrent(
				manager,
				machineId,
				session.id,
				observedAt
			);
			this.warnUnhealthyServices(machineId, healthcheck.serviceHealth);
			const { minimumMachineReleaseVersion } = await this.settings.get();
			const update = machineHealthUpdate(
				machine,
				healthcheck,
				observedAt,
				minimumMachineReleaseVersion
			);
			const gap = recoveredHealthGap(
				machine.lastHealthyAt,
				update.lastHealthyAt ?? undefined
			);
			if (gap) {
				manager.create(MachineHealthGap, { machineId, ...gap });
			}
			const wasDraining = isMachineDraining(machine);
			Object.assign(machine, update);
			wakeSettlementOnDrainingChange(this.wakes, manager, machine, wasDraining);
			if (healthcheck.inventoryDigest) {
				await this.machines.recordInventoryDigest(
					manager,
					machineId,
					healthcheck.inventoryDigest
				);
			}
		});
	}

	async handleCheckMachines() {
		await RequestContext.create(this.entityManager, async () => {
			await this.redisLockProvider.runExclusive(
				MACHINE_HEALTH_CHECK.JOB_NAME,
				MACHINE_HEALTH_CHECK.LOCK_TTL_SECONDS,
				() => this.markStaleMachinesUnresponsive()
			);
		});
	}

	private async markStaleMachinesUnresponsive(): Promise<void> {
		if (
			millisecondsBetween(this.serviceStartTime, new Date()) <=
			MACHINE_HEALTH_STALE_THRESHOLD_MS
		) {
			return;
		}
		const staleBefore = addMilliseconds(
			await databaseNow(this.entityManager),
			-MACHINE_HEALTH_STALE_THRESHOLD_MS
		);
		await this.entityManager.transactional(async (manager) => {
			const machines = await manager.find(
				Machine,
				staleMachineFilter(staleBefore),
				{
					orderBy: { lastChecked: QueryOrder.ASC },
					limit: SANDBOX_WORKER_LIMITS.machineHealthBatchSize,
					lockMode: LockMode.PESSIMISTIC_PARTIAL_WRITE,
				}
			);
			for (const machine of machines) {
				this.logger.warn(
					`Machine ${machine.id} last reported health at ${machine.lastChecked?.toISOString()}, marking as UNRESPONSIVE`
				);
				machine.state = MachineState.UNRESPONSIVE;
			}
		});
	}

	private warnUnhealthyServices(
		machineId: string,
		serviceHealth: readonly MachineServiceHealthDto[] | undefined
	): void {
		const unhealthy = unhealthyServices(serviceHealth);
		if (unhealthy.length === 0) {
			return;
		}
		const summary = unhealthy
			.map(
				(service) =>
					`"${service.serviceName}"${service.errorReason ? ` (${service.errorReason})` : ''}`
			)
			.join(', ');
		this.logger.warn(
			`Machine ${machineId} services reported unhealthy: ${summary}`
		);
	}
}
