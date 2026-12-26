/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { setTimeout as sleep } from 'node:timers/promises';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { pollUntil } from '../../../common/utils/concurrency/poll-until.util';
import { MachineDesiredStateRevisionService } from '../../../machine/services/desired-state/machine-desired-state-revision.service';
import {
	SERVICE_ROUTE_DRAIN,
	SERVICE_ROUTE_POLL_INTERVAL_MILLISECONDS,
} from '../../../networking/constants/service-route.constants';
import { PreviewDeployment } from '../../../preview-deployment/entities/preview-deployment.entity';
import { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../../workload/enums/workload-owner-kind.enum';
import { ENVIRONMENT_NAME_TTL_MILLISECONDS } from '../../constants/service.constants';
import type { Service } from '../../entities/service.entity';
import {
	desiredRevisions,
	type MachineRevision,
	unacknowledgedMachines,
} from '../../queries/environment-name-delivery.query';

@Injectable()
export class ServiceEnvironmentNetworkService {
	private readonly logger = new Logger(ServiceEnvironmentNetworkService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly revisions: MachineDesiredStateRevisionService
	) {}

	async setDetached(
		manager: EntityManager,
		service: Service,
		detached: boolean
	): Promise<void> {
		if (service.detachFromEnvironmentNetwork === detached) return;
		service.detachFromEnvironmentNetwork = detached;
		await this.reconcile(manager, service.id);
	}

	async reconcile(manager: EntityManager, serviceId: string): Promise<void> {
		await this.reconcileMachines(
			manager,
			await this.hostingMachines(manager, serviceId)
		);
	}

	async awaitNamesMoved(
		{ id, detachFromEnvironmentNetwork }: Service,
		signal: AbortSignal
	): Promise<void> {
		if (detachFromEnvironmentNetwork) return;
		const manager = this.entityManager.fork();
		const machineIds = await this.hostingMachines(manager, id);
		if (machineIds.length > 0) {
			const targets = await desiredRevisions(manager, machineIds);
			if (!(await this.awaitApplied(targets, signal))) {
				this.logger.warn(
					`Machines hosting service ${id} did not confirm its environment names within ${SERVICE_ROUTE_DRAIN.timeoutSeconds} seconds; the previous version is stopped now`
				);
			}
		}
		await sleep(ENVIRONMENT_NAME_TTL_MILLISECONDS, undefined, { signal });
	}

	reconcileMachines(
		manager: EntityManager,
		machineIds: readonly (string | null | undefined)[]
	): Promise<void> {
		return this.revisions.advance(
			manager,
			machineIds.filter((machineId) => typeof machineId === 'string')
		);
	}

	private async awaitApplied(
		targets: readonly MachineRevision[],
		signal: AbortSignal
	): Promise<boolean> {
		const applied = await pollUntil(
			async () =>
				(await unacknowledgedMachines(this.entityManager.fork(), targets)) ===
					0 || null,
			{
				timeoutMilliseconds:
					SERVICE_ROUTE_DRAIN.timeoutSeconds * MILLISECONDS_PER_SECOND,
				intervalMilliseconds: SERVICE_ROUTE_POLL_INTERVAL_MILLISECONDS,
				signal,
			}
		);
		return applied !== null;
	}

	private async hostingMachines(
		manager: EntityManager,
		serviceId: string
	): Promise<string[]> {
		const previews = await manager.find(
			PreviewDeployment,
			{ serviceId },
			{ fields: ['id'], disableIdentityMap: true }
		);
		const workloads = await manager.find(
			Workload,
			{
				$or: [
					{ ownerKind: WorkloadOwnerKind.SERVICE, ownerId: serviceId },
					{
						ownerKind: WorkloadOwnerKind.PREVIEW,
						ownerId: { $in: previews.map(({ id }) => id) },
					},
				],
				desiredState: { $ne: WorkloadDesiredState.DESTROYED },
				machineId: { $ne: null },
			},
			{ fields: ['machineId'] }
		);
		return [
			...new Set(
				workloads.flatMap(({ machineId }) => (machineId ? [machineId] : []))
			),
		];
	}
}
