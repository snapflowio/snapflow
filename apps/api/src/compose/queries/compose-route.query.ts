/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Domain } from '../../domain/entities/domain.entity';
import { ServicePort } from '../../service/entities/service-port.entity';
import { containerPortProtocol } from '../../service/utils/service-port-protocol.util';
import { PodPortProtocol } from '../../workload/enums/pod-port-protocol.enum';
import type { ContainerPort } from '../../workload/utils/pod-port.util';

export interface ComposeRoutes {
	domains: ContainerPort[];
	ports: ContainerPort[];
}

export async function composeRoutes(
	manager: EntityManager,
	serviceId: string
): Promise<ComposeRoutes> {
	const domains = await manager.find(
		Domain,
		{ serviceId },
		{ fields: ['serviceName', 'port'], disableIdentityMap: true }
	);
	const ports = await manager.find(
		ServicePort,
		{ serviceId, declared: false },
		{
			fields: ['serviceName', 'targetPort', 'protocol'],
			disableIdentityMap: true,
		}
	);
	return {
		domains: domains.map(({ serviceName, port }) => ({
			serviceName,
			port,
			protocol: PodPortProtocol.TCP,
		})),
		ports: ports.map(({ serviceName, targetPort, protocol }) => ({
			serviceName,
			port: targetPort,
			protocol: containerPortProtocol(protocol),
		})),
	};
}
