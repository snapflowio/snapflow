/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { SERVICE_ROUTE_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import { ServiceExposureService } from '../../networking/services/exposure/service-exposure.service';
import { isReservedServiceTargetPort } from '../../networking/utils/exposure/user-exposure-target-port.util';
import type { Service } from '../../service/entities/service.entity';
import {
	isPreviousReplica,
	routableReplicas,
} from '../../service/utils/readiness/serving-replicas.util';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import type { Domain } from '../entities/domain.entity';
import { routedDomains } from '../queries/domain-route.query';
import {
	type ServiceRouteSources,
	serviceRouteSources,
} from '../queries/service-route-source.query';
import { domainRoute, portRoute } from '../utils/service-route.util';

type RouteOwner = Pick<Domain, 'organizationId' | 'serviceId' | 'sandboxId'>;

const PORT_PREFERENCE = { holder: 0, ready: 1, unavailable: 2 } as const;

function routableWorkloads(
	sources: ServiceRouteSources,
	released: readonly Workload[]
): readonly Workload[] {
	return routableReplicas(
		sources.workloads,
		sources.rollout,
		new Set([
			...sources.routeHoldingWorkloadIds,
			...released.map(({ id }) => id),
		])
	);
}

function portPreference(
	{ portHoldingWorkloadIds }: ServiceRouteSources,
	{ id, state, workloadReady }: Workload
): number {
	if (state !== WorkloadState.STARTED || !workloadReady) {
		return PORT_PREFERENCE.unavailable;
	}
	return portHoldingWorkloadIds.has(id)
		? PORT_PREFERENCE.holder
		: PORT_PREFERENCE.ready;
}

function primaryWorkload(
	sources: ServiceRouteSources,
	workloads: readonly Workload[]
): Workload | null {
	const isPrevious = (workload: Workload) =>
		isPreviousReplica(sources.rollout, workload);
	const [primary] = workloads.toSorted(
		(left, right) =>
			Number(isPrevious(left)) - Number(isPrevious(right)) ||
			portPreference(sources, left) - portPreference(sources, right) ||
			left.replicaIndex - right.replicaIndex
	);
	return primary ?? null;
}

@Injectable()
export class DomainRoutingService {
	constructor(private readonly serviceExposures: ServiceExposureService) {}

	async lockOwners(
		manager: EntityManager,
		domains: readonly RouteOwner[]
	): Promise<void> {
		const ownerIds = new Set(
			domains.flatMap(
				({ serviceId, sandboxId }) => serviceId ?? sandboxId ?? []
			)
		);
		for (const ownerId of [...ownerIds].sort()) {
			await lockAdvisoryKey(manager, ownerId, SERVICE_ROUTE_LOCK_NAMESPACE);
		}
	}

	async syncOwner(
		manager: EntityManager,
		{ organizationId, serviceId, sandboxId }: RouteOwner
	): Promise<void> {
		if (serviceId) {
			await this.sync(manager, { id: serviceId, organizationId });
		} else if (sandboxId) {
			await this.syncSandbox(manager, organizationId, sandboxId);
		}
	}

	async sync(
		manager: EntityManager,
		service: Pick<Service, 'id' | 'organizationId'>,
		released: readonly Workload[] = []
	): Promise<void> {
		await lockAdvisoryKey(manager, service.id, SERVICE_ROUTE_LOCK_NAMESPACE);
		const sources = await serviceRouteSources(manager, service.id);
		const routable = routableWorkloads(sources, released);
		const workloadIds = routable.map(({ id }) => id);
		const primary = primaryWorkload(sources, routable);
		const podPorts = (primary && sources.podPorts.get(primary.id)) ?? [];
		const redirects = sources.redirects.map(
			({ regex, replacement, permanent }) => ({ regex, replacement, permanent })
		);
		const basicAuth = sources.basicAuth.map(({ username, passwordHash }) => ({
			username,
			passwordHash,
		}));
		const routes = [
			...sources.domains.map((domain) =>
				domainRoute(domain, { workloadIds, podPorts, redirects, basicAuth })
			),
			...sources.ports.map((servicePort) =>
				portRoute(servicePort, {
					workloadIds: primary ? [primary.id] : [],
					podPorts,
				})
			),
		].filter(({ targetPort }) => !isReservedServiceTargetPort(targetPort));
		await this.serviceExposures.reconcile(manager, {
			organizationId: service.organizationId,
			owner: { serviceId: service.id },
			workloads: sources.workloads,
			routes,
		});
	}

	waitRouted(
		workloads: readonly Workload[],
		signal?: AbortSignal
	): Promise<boolean> {
		return this.serviceExposures.waitRouted(
			workloads.map(({ id }) => id),
			signal
		);
	}

	waitDrained(
		workloads: readonly Workload[],
		signal: AbortSignal
	): Promise<boolean> {
		return this.serviceExposures.waitDrained(
			workloads.map(({ id }) => id),
			signal
		);
	}

	private async syncSandbox(
		manager: EntityManager,
		organizationId: string,
		sandboxId: string
	): Promise<void> {
		await lockAdvisoryKey(manager, sandboxId, SERVICE_ROUTE_LOCK_NAMESPACE);
		const workloads = await manager.find(Workload, {
			ownerKind: WorkloadOwnerKind.SANDBOX,
			ownerId: sandboxId,
			desiredState: { $ne: WorkloadDesiredState.DESTROYED },
		});
		const workloadIds = workloads.map(({ id }) => id);
		const domains = await routedDomains(manager, { sandboxId });
		await this.serviceExposures.reconcile(manager, {
			organizationId,
			owner: { sandboxId },
			workloads,
			routes: domains.map((domain) =>
				domainRoute(domain, {
					workloadIds,
					podPorts: [],
					redirects: [],
					basicAuth: [],
				})
			),
		});
	}
}
