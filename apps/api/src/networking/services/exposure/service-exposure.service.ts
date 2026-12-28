/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { isDeepStrictEqual } from 'node:util';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { EXPOSURE_PROVISIONING_LOCK_NAMESPACE } from '../../../common/constants/advisory-lock.constants';
import { pollUntil } from '../../../common/utils/concurrency/poll-until.util';
import { lockAdvisoryKey } from '../../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import type { Workload } from '../../../workload/entities/workload.entity';
import { ACTIVE_BACKEND_STATES } from '../../constants/exposure.constants';
import {
	SERVICE_ROUTE_ACTIVATION,
	SERVICE_ROUTE_DRAIN,
	SERVICE_ROUTE_POLL_INTERVAL_MILLISECONDS,
} from '../../constants/service-route.constants';
import { Exposure } from '../../entities/exposure.entity';
import { ExposureBackend } from '../../entities/exposure-backend.entity';
import { EXPOSURE_DESIRED_STATE } from '../../enums/exposure-desired-state.enum';
import { EXPOSURE_OBSERVED_STATE } from '../../enums/exposure-observed-state.enum';
import { lockExposuresWhere } from '../../utils/network-lock.util';
import { ExposureProvisioningService } from './exposure-provisioning.service';
import { ExposureReconciliationQueueService } from './exposure-reconciliation-queue.service';

type RouteFields = Pick<
	Exposure,
	| 'name'
	| 'protocol'
	| 'visibility'
	| 'targetPort'
	| 'policy'
	| 'domainId'
	| 'domainRoute'
	| 'dnsHostname'
	| 'publicPortReservationId'
>;

export interface ServiceRoute extends RouteFields {
	workloadIds: readonly string[];
}

export interface ServiceRouting {
	organizationId: string;
	owner: Partial<
		Pick<Exposure, 'serviceId' | 'previewDeploymentId' | 'sandboxId'>
	>;
	workloads: readonly Workload[];
	routes: readonly ServiceRoute[];
}

const ROUTE_FIELDS = [
	'visibility',
	'targetPort',
	'policy',
	'domainRoute',
	'dnsHostname',
] as const satisfies readonly (keyof RouteFields)[];

const ROUTED_EXPOSURE = {
	$or: [
		{ domainId: { $ne: null } },
		{ publicPortReservationId: { $ne: null } },
	],
};

function routeKey(workloadId: string, name: string): string {
	return `${workloadId}/${name}`;
}

function routeChanged(exposure: Exposure, route: ServiceRoute): boolean {
	return ROUTE_FIELDS.some(
		(field) => !isDeepStrictEqual(exposure[field], route[field])
	);
}

@Injectable()
export class ServiceExposureService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly provisioning: ExposureProvisioningService,
		private readonly reconciliationQueue: ExposureReconciliationQueueService
	) {}

	async reconcile(
		manager: EntityManager,
		routing: ServiceRouting
	): Promise<void> {
		const wanted = this.wantedRoutes(routing);
		const existing = await lockExposuresWhere(manager, {
			...routing.owner,
			desiredState: { $ne: EXPOSURE_DESIRED_STATE.DELETED },
			...ROUTED_EXPOSURE,
		});
		const now = await databaseNow(manager);
		for (const exposure of existing) {
			const key = routeKey(exposure.workloadId, exposure.name);
			const target = wanted.get(key);
			wanted.delete(key);
			const deleting =
				exposure.desiredState === EXPOSURE_DESIRED_STATE.DELETING;
			if (!target) {
				if (!deleting) await this.markDeleting(manager, exposure, now);
			} else if (deleting || routeChanged(exposure, target.route)) {
				await this.update(manager, exposure, target.route);
			}
		}
		for (const { route, workload } of wanted.values()) {
			await this.create(manager, routing, workload, route);
		}
		await manager.flush();
	}

	waitRouted(
		workloadIds: readonly string[],
		signal?: AbortSignal
	): Promise<boolean> {
		return this.waitUntilNone(
			(manager) =>
				manager.count(Exposure, {
					workloadId: { $in: [...workloadIds] },
					domainId: { $ne: null },
					desiredState: EXPOSURE_DESIRED_STATE.ACTIVE,
					observedState: { $ne: EXPOSURE_OBSERVED_STATE.ACTIVE },
				}),
			SERVICE_ROUTE_ACTIVATION.timeoutSeconds,
			signal
		);
	}

	async waitDrained(
		workloadIds: readonly string[],
		signal: AbortSignal
	): Promise<boolean> {
		const exposures = await this.entityManager.fork().find(
			Exposure,
			{
				workloadId: { $in: [...workloadIds] },
				desiredState: { $ne: EXPOSURE_DESIRED_STATE.DELETED },
				...ROUTED_EXPOSURE,
			},
			{ fields: ['id'] }
		);
		if (exposures.length === 0) return true;
		return this.waitUntilNone(
			(manager) =>
				manager.count(ExposureBackend, {
					exposureId: { $in: exposures.map(({ id }) => id) },
					state: { $in: [...ACTIVE_BACKEND_STATES] },
				}),
			SERVICE_ROUTE_DRAIN.timeoutSeconds,
			signal
		);
	}

	private async waitUntilNone(
		countRemaining: (manager: EntityManager) => Promise<number>,
		timeoutSeconds: number,
		signal?: AbortSignal
	): Promise<boolean> {
		const none = await pollUntil(
			async () =>
				(await countRemaining(this.entityManager.fork())) === 0 || null,
			{
				timeoutMilliseconds: timeoutSeconds * MILLISECONDS_PER_SECOND,
				intervalMilliseconds: SERVICE_ROUTE_POLL_INTERVAL_MILLISECONDS,
				signal,
			}
		);
		return none !== null;
	}

	private wantedRoutes(
		routing: ServiceRouting
	): Map<string, { route: ServiceRoute; workload: Workload }> {
		const workloads = new Map(
			routing.workloads.map((workload) => [workload.id, workload])
		);
		const wanted = new Map<
			string,
			{ route: ServiceRoute; workload: Workload }
		>();
		for (const route of routing.routes) {
			for (const workloadId of route.workloadIds) {
				const workload = workloads.get(workloadId);
				if (!workload) continue;
				wanted.set(routeKey(workloadId, route.name), { route, workload });
			}
		}
		return wanted;
	}

	private async create(
		manager: EntityManager,
		routing: ServiceRouting,
		workload: Workload,
		route: ServiceRoute
	): Promise<void> {
		await lockAdvisoryKey(
			manager,
			workload.id,
			EXPOSURE_PROVISIONING_LOCK_NAMESPACE
		);
		await this.provisioning.insert(manager, workload, {
			organizationId: routing.organizationId,
			name: route.name,
			protocol: route.protocol,
			visibility: route.visibility,
			targetPort: route.targetPort,
			policy: route.policy,
			domainId: route.domainId,
			domainRoute: route.domainRoute,
			dnsHostname: route.dnsHostname,
			publicPortReservationId: route.publicPortReservationId,
		});
	}

	private async update(
		manager: EntityManager,
		exposure: Exposure,
		route: ServiceRoute
	): Promise<void> {
		exposure.visibility = route.visibility;
		exposure.targetPort = route.targetPort;
		exposure.policy = route.policy;
		exposure.domainRoute = route.domainRoute;
		exposure.dnsHostname = route.dnsHostname;
		exposure.desiredState = EXPOSURE_DESIRED_STATE.ACTIVE;
		exposure.deletionRequestedAt = null;
		exposure.generation += 1;
		exposure.observedState = EXPOSURE_OBSERVED_STATE.PENDING;
		exposure.lastError = null;
		await this.reconciliationQueue.enqueue(
			manager,
			exposure.id,
			exposure.generation
		);
	}

	private async markDeleting(
		manager: EntityManager,
		exposure: Exposure,
		now: Date
	): Promise<void> {
		exposure.desiredState = EXPOSURE_DESIRED_STATE.DELETING;
		exposure.observedState = EXPOSURE_OBSERVED_STATE.DELETING;
		exposure.deletionRequestedAt = now;
		exposure.generation += 1;
		exposure.lastError = null;
		await this.reconciliationQueue.enqueue(
			manager,
			exposure.id,
			exposure.generation
		);
	}
}
