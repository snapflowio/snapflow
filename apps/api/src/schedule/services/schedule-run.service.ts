/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import { isServiceReturning } from '../../deployment/queries/service-returning.query';
import {
	DeploymentRecordService,
	type DeploymentRecordStart,
} from '../../deployment/services/deployment-record.service';
import { DeploymentRunService } from '../../deployment/services/deployment-run.service';
import type {
	CronDispatchTarget,
	CronOccurrence,
} from '../../infra/cron-dispatch/types/cron-dispatch.types';
import { postponeCronOwner } from '../../infra/cron-dispatch/utils/postpone-cron-owner.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { Organization } from '../../organization/entities/organization.entity';
import { isSuspensionActive } from '../../organization/utils/organization-suspension.util';
import { Service } from '../../service/entities/service.entity';
import { ServiceWorkloadService } from '../../service/services/runtime/service-workload.service';
import { WorkloadCommandService } from '../../workload/services/runtime/workload-command.service';
import {
	SCHEDULE_CATCH_UP_SECONDS,
	SCHEDULE_REASON,
	SCHEDULE_SHELL_COMMAND_FLAG,
} from '../constants/schedule.constants';
import { Schedule } from '../entities/schedule.entity';
import { SCHEDULE_ERRORS } from '../exceptions/schedule.exception';

@Injectable()
export class ScheduleRunService implements CronDispatchTarget {
	readonly entity = Schedule;
	readonly catchUpSeconds = SCHEDULE_CATCH_UP_SECONDS;

	constructor(
		private readonly workloads: ServiceWorkloadService,
		private readonly commands: WorkloadCommandService,
		private readonly records: DeploymentRecordService,
		private readonly runs: DeploymentRunService
	) {}

	async start(
		manager: EntityManager,
		scheduleId: string,
		{ missed }: CronOccurrence
	): Promise<void> {
		const schedule = await manager.findOneOrFail(Schedule, { id: scheduleId });
		if (missed) {
			await this.runs.skip(
				manager,
				runRecord(schedule),
				SCHEDULE_REASON.MISSED
			);
			return;
		}
		if (await this.isSuspended(manager, schedule)) {
			await this.runs.skip(
				manager,
				runRecord(schedule),
				SCHEDULE_REASON.SUSPENDED
			);
			return;
		}
		const workload = await this.workloads.ready(schedule.serviceId);
		if (!workload) {
			const returning = await isServiceReturning(manager, schedule.serviceId);
			if (returning && (await postponeCronOwner(manager, schedule))) return;
			await this.runs.skip(
				manager,
				runRecord(schedule),
				SCHEDULE_REASON.NOT_RUNNING
			);
			return;
		}
		await this.supersede(manager, schedule);
		if (!schedule.enabled) return;
		await this.execute(manager, schedule, workload.id);
	}

	async recordFailure(
		manager: EntityManager,
		scheduleId: string,
		reason: string
	): Promise<void> {
		const schedule = await manager.findOneOrFail(Schedule, { id: scheduleId });
		await this.records.finish(
			manager,
			await this.records.start(manager, runRecord(schedule)),
			DeploymentStatus.ERROR,
			reason
		);
	}

	async run(
		manager: EntityManager,
		schedule: Schedule
	): Promise<Deployment | null> {
		if (await this.isSuspended(manager, schedule)) {
			throw SCHEDULE_ERRORS.organizationSuspended();
		}
		const workload = await this.workloads.ready(schedule.serviceId);
		if (!workload) return null;
		await this.supersede(manager, schedule);
		return this.execute(manager, schedule, workload.id);
	}

	private async isSuspended(
		manager: EntityManager,
		{ organizationId }: Schedule
	): Promise<boolean> {
		const organization = await manager.findOneOrFail(
			Organization,
			{ id: organizationId },
			{ fields: ['suspended', 'suspendedUntil'], disableIdentityMap: true }
		);
		return isSuspensionActive(organization, await databaseNow(manager));
	}

	private supersede(manager: EntityManager, { id }: Schedule): Promise<void> {
		return this.runs.supersede(manager, {
			kind: DeploymentOwnerKind.SCHEDULE,
			id,
		});
	}

	private async execute(
		manager: EntityManager,
		schedule: Schedule,
		workloadId: string
	): Promise<Deployment> {
		const { appName } = await manager.findOneOrFail(Service, {
			id: schedule.serviceId,
		});
		const deployment = await this.records.start(manager, runRecord(schedule));
		const job = await this.commands.run(
			workloadId,
			{
				container: schedule.serviceName ?? appName,
				command: [
					schedule.shell,
					SCHEDULE_SHELL_COMMAND_FLAG,
					schedule.command,
				],
				timeoutSeconds: schedule.timeoutSeconds,
			},
			{ manager }
		);
		deployment.machineId = job.machineId;
		deployment.machineJobId = job.id;
		await manager.flush();
		return deployment;
	}
}

function runRecord({
	id,
	organizationId,
	name,
}: Schedule): DeploymentRecordStart {
	return {
		organizationId,
		kind: DeploymentKind.SCHEDULE,
		owner: { kind: DeploymentOwnerKind.SCHEDULE, id },
		title: name,
	};
}
