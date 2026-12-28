/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { DeploymentTrigger } from '@snapflow/schemas/deployment/enums/deployment-trigger.enum';
import { ServiceStatus } from '@snapflow/schemas/service/enums/service-status.enum';
import Redis from 'ioredis';
import {
	mapSequentially,
	settleSequentially,
} from '../../../common/utils/concurrency/sequential-async.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { DeploymentRecordService } from '../../../deployment/services/deployment-record.service';
import { Volume } from '../../../volume/entities/volume.entity';
import { pageAfterCursor } from '../../../workload/utils/keyset-batch.util';
import {
	LOST_MACHINE_RELOCATION,
	SERVICE_DEPLOYMENT_TITLES,
} from '../../constants/service.constants';
import { Service } from '../../entities/service.entity';
import { StrandedReason } from '../../enums/stranded-reason.enum';
import {
	interruptedRelocations,
	type StrandedServiceGroup,
	strandedServiceGroups,
} from '../../queries/stranded-services.query';
import { dataWaitsForMachine } from '../../utils/rollout/data-recovery.util';
import { ServiceActionService } from '../actions/service-action.service';
import { ServiceRelocationPlanner } from './service-relocation-planner.service';

const MOVE_TITLE: Readonly<Record<StrandedReason, string>> = {
	[StrandedReason.OFFLINE]: SERVICE_DEPLOYMENT_TITLES.MACHINE_LOST,
	[StrandedReason.LEAVING]: 'Moved because its machine is being withdrawn',
	[StrandedReason.DISPLACED]:
		'Moved because its machine no longer has a place for it',
	[StrandedReason.APART]: 'Moved to the machine of its environment',
};
const MACHINE_AWAITED_TITLE = 'Waiting for the machine that holds its data';

const CURSOR_KEY = {
	GROUPS: `${LOST_MACHINE_RELOCATION.JOB}:groups`,
	INTERRUPTED: `${LOST_MACHINE_RELOCATION.JOB}:interrupted`,
} as const;

interface ServiceMove {
	title: string;
	serviceIds: readonly string[];
	machineId?: string | null;
	waitingServiceIds?: readonly string[];
}

@Injectable()
export class LostMachineRelocationService {
	private readonly logger = new Logger(LostMachineRelocationService.name);

	constructor(
		private readonly entityManager: EntityManager,
		@InjectRedis() private readonly redis: Redis,
		private readonly actions: ServiceActionService,
		private readonly deployments: DeploymentRecordService,
		private readonly planner: ServiceRelocationPlanner
	) {}

	async relocateStranded(): Promise<void> {
		const manager = this.entityManager.fork();
		const policy = await this.planner.policy();
		const groups = await pageAfterCursor(
			this.redis,
			CURSOR_KEY.GROUPS,
			LOST_MACHINE_RELOCATION.BATCH_SIZE,
			(after) => strandedServiceGroups(manager, policy, after)
		);
		const interrupted = await pageAfterCursor(
			this.redis,
			CURSOR_KEY.INTERRUPTED,
			LOST_MACHINE_RELOCATION.BATCH_SIZE,
			(after) => interruptedRelocations(manager, after)
		);
		await settleSequentially(groups, (group) =>
			this.attempt(group.id, async () =>
				this.relocate(await this.moveOf(group))
			)
		);
		await settleSequentially(interrupted, ({ id }) =>
			this.attempt(id, async () =>
				this.relocate({
					title: SERVICE_DEPLOYMENT_TITLES.MACHINE_LOST,
					serviceIds: await this.movable([id]),
				})
			)
		);
	}

	private async attempt(
		serviceId: string,
		work: () => Promise<void>
	): Promise<void> {
		try {
			await work();
		} catch (error) {
			this.logger.warn(
				`Could not move service ${serviceId} to another machine: ${errorMessage(error)}`
			);
		}
	}

	private async moveOf({
		reason,
		serviceIds,
		waitingServiceIds,
		announced,
	}: StrandedServiceGroup): Promise<ServiceMove> {
		const title = MOVE_TITLE[reason];
		if (reason === StrandedReason.DISPLACED) {
			const [id] = serviceIds;
			const destination = await this.planner.destinationOfDisplaced(
				await this.service(id)
			);
			return { title, serviceIds: destination ? [id] : [], ...destination };
		}
		return {
			title,
			waitingServiceIds,
			serviceIds:
				announced || reason === StrandedReason.APART
					? await this.movable(serviceIds)
					: serviceIds,
		};
	}

	private async movable(serviceIds: readonly string[]): Promise<string[]> {
		const checked = await mapSequentially(serviceIds, async (id) =>
			(await this.planner.canMove(await this.service(id), serviceIds))
				? [id]
				: []
		);
		return checked.flat();
	}

	private service(id: string): Promise<Service> {
		return this.entityManager.fork().findOneOrFail(Service, { id });
	}

	private async relocate({
		title,
		serviceIds,
		machineId = null,
		waitingServiceIds = [],
	}: ServiceMove): Promise<void> {
		const ids = [...serviceIds, ...waitingServiceIds];
		if (ids.length === 0) return;
		await this.entityManager.fork().transactional(async (manager) => {
			const services = await manager.find(
				Service,
				{ id: { $in: ids } },
				{ orderBy: { id: 'ASC' }, lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			for (const service of services) {
				const stays = waitingServiceIds.includes(service.id);
				const deployment = await this.actions.enqueueFor(
					manager,
					service,
					DeploymentKind.RELOCATE,
					{ title: stays ? MACHINE_AWAITED_TITLE : title, machineId },
					{ trigger: DeploymentTrigger.SYSTEM, triggeredBy: null }
				);
				if (!stays) continue;
				const volume = await manager.findOneOrFail(Volume, {
					id: service.dataVolumeId,
				});
				service.status = ServiceStatus.ERROR;
				await this.deployments.finish(
					manager,
					deployment,
					DeploymentStatus.ERROR,
					errorMessage(dataWaitsForMachine(volume))
				);
			}
		});
		this.logger.log(`${title}: ${ids.join(', ')}`);
	}
}
