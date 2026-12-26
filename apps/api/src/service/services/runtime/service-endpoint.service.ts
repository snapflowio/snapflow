/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ServicePortProtocol } from '@snapflow/schemas/service/enums/service-port-protocol.enum';
import { Domain } from '../../../domain/entities/domain.entity';
import type { WorkloadPodSource } from '../../../workload/utils/runtime/workload-runtime-spec.util';
import { ServicePort } from '../../entities/service-port.entity';
import {
	EndpointProtocol,
	type ServiceEndpoint,
	withEndpointHealth,
} from '../../utils/readiness/endpoint-health.util';

const ENDPOINT_ORDER = {
	createdAt: QueryOrder.ASC,
	id: QueryOrder.ASC,
} as const;

@Injectable()
export class ServiceEndpointService {
	constructor(private readonly entityManager: EntityManager) {}

	async withEndpointHealth(
		serviceId: string,
		pod: WorkloadPodSource
	): Promise<WorkloadPodSource> {
		return withEndpointHealth(pod, await this.endpoints(serviceId));
	}

	private async endpoints(serviceId: string): Promise<ServiceEndpoint[]> {
		const manager = this.entityManager.fork();
		const domains = await manager.find(
			Domain,
			{ serviceId, enabled: true },
			{ fields: ['serviceName', 'port'], orderBy: ENDPOINT_ORDER }
		);
		const ports = await manager.find(
			ServicePort,
			{ serviceId, protocol: ServicePortProtocol.TCP },
			{ fields: ['serviceName', 'targetPort'], orderBy: ENDPOINT_ORDER }
		);
		return [
			...domains.map(({ serviceName, port }) => ({
				container: serviceName,
				port,
				protocol: EndpointProtocol.HTTP,
			})),
			...ports.map(({ serviceName, targetPort }) => ({
				container: serviceName,
				port: targetPort,
				protocol: EndpointProtocol.TCP,
			})),
		];
	}
}
