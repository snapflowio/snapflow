/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import type { PodPort } from '../../machine/dto/contract/workload-pod.dto';
import { Exposure } from '../../networking/entities/exposure.entity';
import { EXPOSURE_DESIRED_STATE } from '../../networking/enums/exposure-desired-state.enum';
import { ServiceBasicAuth } from '../../service/entities/service-basic-auth.entity';
import { ServicePort } from '../../service/entities/service-port.entity';
import { ServiceRedirect } from '../../service/entities/service-redirect.entity';
import { ServiceRollout } from '../../service/entities/service-rollout.entity';
import { ServiceRolloutStage } from '../../service/enums/service-rollout-stage.enum';
import {
	isPreviousReplica,
	type RolloutProgression,
} from '../../service/utils/readiness/serving-replicas.util';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { workloadPodPorts } from '../../workload/queries/workload-pod-port.query';
import type { Domain } from '../entities/domain.entity';
import { routedDomains } from './domain-route.query';

const CREATION_ORDER = {
	createdAt: QueryOrder.ASC,
	id: QueryOrder.ASC,
} as const;

export interface ServiceRouteSources {
	workloads: Workload[];
	rollout: RolloutProgression | null;
	routeHoldingWorkloadIds: ReadonlySet<string>;
	portHoldingWorkloadIds: ReadonlySet<string>;
	domains: Domain[];
	ports: ServicePort[];
	podPorts: ReadonlyMap<string, readonly PodPort[]>;
	redirects: ServiceRedirect[];
	basicAuth: ServiceBasicAuth[];
}

export async function serviceRouteSources(
	manager: EntityManager,
	serviceId: string
): Promise<ServiceRouteSources> {
	const rollout = await manager.findOne(
		ServiceRollout,
		{ serviceId },
		{
			fields: ['stage', 'strategy', 'previousWorkloadIds'],
			disableIdentityMap: true,
		}
	);
	const replicas = await manager.find(
		Workload,
		{
			ownerKind: WorkloadOwnerKind.SERVICE,
			ownerId: serviceId,
			desiredState: { $ne: WorkloadDesiredState.DESTROYED },
		},
		{ orderBy: { replicaIndex: QueryOrder.ASC, createdAt: QueryOrder.ASC } }
	);
	const workloads =
		rollout?.stage === ServiceRolloutStage.ROUTED
			? replicas.filter((replica) => !isPreviousReplica(rollout, replica))
			: replicas;
	const routeHolders = await manager.find(
		Exposure,
		{
			serviceId,
			desiredState: EXPOSURE_DESIRED_STATE.ACTIVE,
			$or: [
				{ domainId: { $ne: null } },
				{ publicPortReservationId: { $ne: null } },
			],
		},
		{
			fields: ['workloadId', 'publicPortReservationId'],
			disableIdentityMap: true,
		}
	);
	return {
		workloads,
		rollout,
		routeHoldingWorkloadIds: new Set(
			routeHolders.map(({ workloadId }) => workloadId)
		),
		portHoldingWorkloadIds: new Set(
			routeHolders
				.filter(({ publicPortReservationId }) => publicPortReservationId)
				.map(({ workloadId }) => workloadId)
		),
		domains: await routedDomains(manager, { serviceId }),
		podPorts: await workloadPodPorts(
			manager,
			workloads.map(({ id }) => id)
		),
		ports: await manager.find(
			ServicePort,
			{ serviceId },
			{ orderBy: CREATION_ORDER }
		),
		redirects: await manager.find(
			ServiceRedirect,
			{ serviceId },
			{ orderBy: CREATION_ORDER }
		),
		basicAuth: await manager.find(
			ServiceBasicAuth,
			{ serviceId },
			{ orderBy: CREATION_ORDER }
		),
	};
}
