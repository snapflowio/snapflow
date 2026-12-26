/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { nextCronRun } from '@snapflow/schemas/common/utils/cron.util';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { SCHEDULE_LIMITS } from '@snapflow/schemas/schedule/constants/schedule.constants';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { withoutUndefined } from '../../common/utils/defined-fields.util';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import { DeploymentService } from '../../deployment/services/deployment.service';
import { DeploymentRunService } from '../../deployment/services/deployment-run.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import type { Service } from '../../service/entities/service.entity';
import { SERVICE_ERRORS } from '../../service/exceptions/service-rule.exception';
import { ServiceService } from '../../service/services/service.service';
import {
	SCHEDULE_REASON,
	SCHEDULE_RUNS_LIST_LIMIT,
} from '../constants/schedule.constants';
import type { CreateScheduleDto, UpdateScheduleDto } from '../dto/schedule.dto';
import { Schedule } from '../entities/schedule.entity';
import { SCHEDULE_ERRORS } from '../exceptions/schedule.exception';
import { ScheduleRunService } from './schedule-run.service';

@Injectable()
export class ScheduleService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly deployments: DeploymentService,
		private readonly runs: DeploymentRunService,
		private readonly scheduleRuns: ScheduleRunService
	) {}

	list(organizationId: string, serviceId: string): Promise<Schedule[]> {
		return this.entityManager.find(
			Schedule,
			{ organizationId, serviceId },
			{ orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } }
		);
	}

	findOne(organizationId: string, scheduleId: string): Promise<Schedule> {
		return this.require(this.entityManager, organizationId, scheduleId);
	}

	create(
		organizationId: string,
		serviceId: string,
		input: CreateScheduleDto
	): Promise<Schedule> {
		return this.entityManager.transactional(async (manager) => {
			const service = await this.services.require(
				manager,
				organizationId,
				serviceId,
				LockMode.PESSIMISTIC_WRITE
			);
			assertContainer(service, input.serviceName);
			const count = await manager.count(Schedule, { serviceId });
			if (count >= SCHEDULE_LIMITS.MAXIMUM_PER_SERVICE) {
				throw SCHEDULE_ERRORS.limitReached();
			}
			const schedule = manager.create(Schedule, {
				...input,
				id: randomUUID(),
				organizationId,
				serviceId,
			});
			await plan(manager, schedule);
			await manager.flush();
			return schedule;
		});
	}

	update(
		organizationId: string,
		scheduleId: string,
		input: UpdateScheduleDto
	): Promise<Schedule> {
		return this.entityManager.transactional(async (manager) => {
			const schedule = await this.require(
				manager,
				organizationId,
				scheduleId,
				LockMode.PESSIMISTIC_WRITE
			);
			if (input.serviceName) {
				assertContainer(
					await this.services.require(
						manager,
						organizationId,
						schedule.serviceId
					),
					input.serviceName
				);
			}
			const { cronExpression, timezone, enabled } = schedule;
			manager.assign(schedule, {
				...withoutUndefined(input),
				consecutiveFailures: 0,
				failingSince: null,
			});
			if (input.enabled !== undefined) schedule.disabledReason = null;
			if (
				schedule.cronExpression !== cronExpression ||
				schedule.timezone !== timezone ||
				schedule.enabled !== enabled
			) {
				await plan(manager, schedule);
			}
			await manager.flush();
			return schedule;
		});
	}

	remove(organizationId: string, scheduleId: string): Promise<void> {
		return this.entityManager.transactional(async (manager) => {
			await this.require(manager, organizationId, scheduleId);
			await this.discardRuns(manager, scheduleId);
			const schedule = await this.require(
				manager,
				organizationId,
				scheduleId,
				LockMode.PESSIMISTIC_WRITE
			);
			await this.discardRuns(manager, scheduleId);
			await manager.remove(schedule).flush();
		});
	}

	run(organizationId: string, scheduleId: string): Promise<Deployment> {
		return this.entityManager.transactional(async (manager) => {
			const deployment = await this.scheduleRuns.run(
				manager,
				await this.require(
					manager,
					organizationId,
					scheduleId,
					LockMode.PESSIMISTIC_WRITE
				)
			);
			if (!deployment) throw SERVICE_ERRORS.notRunning();
			return deployment;
		});
	}

	listRuns(scheduleId: string): Promise<Deployment[]> {
		return this.deployments.listByOwner(
			{ kind: DeploymentOwnerKind.SCHEDULE, id: scheduleId },
			SCHEDULE_RUNS_LIST_LIMIT
		);
	}

	private discardRuns(
		manager: EntityManager,
		scheduleId: string
	): Promise<void> {
		return this.runs.discard(
			manager,
			[{ kind: DeploymentOwnerKind.SCHEDULE, id: scheduleId }],
			SCHEDULE_REASON.SCHEDULE_DELETED
		);
	}

	private async require(
		manager: EntityManager,
		organizationId: string,
		scheduleId: string,
		lockMode?: LockMode
	): Promise<Schedule> {
		const schedule = await manager.findOne(
			Schedule,
			{ id: scheduleId, organizationId },
			lockMode ? { lockMode } : {}
		);
		if (!schedule) throw SCHEDULE_ERRORS.notFound();
		return schedule;
	}
}

async function plan(manager: EntityManager, schedule: Schedule): Promise<void> {
	schedule.nextRunAt = schedule.enabled
		? nextCronRun(
				schedule.cronExpression,
				schedule.timezone,
				await databaseNow(manager)
			)
		: null;
}

function assertContainer(
	{ kind }: Service,
	serviceName: string | undefined
): void {
	switch (kind) {
		case ServiceKind.APPLICATION:
			if (serviceName) throw SCHEDULE_ERRORS.serviceNameUnsupported();
			return;
		case ServiceKind.COMPOSE:
			if (!serviceName) throw SCHEDULE_ERRORS.serviceNameRequired();
			return;
		case ServiceKind.DATABASE:
			throw SCHEDULE_ERRORS.serviceUnsupported();
	}
}
