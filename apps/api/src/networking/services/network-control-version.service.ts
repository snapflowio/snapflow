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
import { ControlWakeService } from '../../infra/control-wake/services/control-wake.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { lockRowIdsForNoKeyUpdate } from '../../infra/database/utils/row-lock.util';
import { Machine } from '../../machine/entities/machine.entity';
import { NETWORK_WAKE_TOPIC } from '../constants/networking.constants';
import { Edge } from '../entities/edge.entity';
import { serviceHostEdgeIds } from '../queries/host-edge.query';
import {
	advanceEdgeRouteTables,
	advanceMachineTunnelPlans,
} from '../queries/network-control-version.query';

@Injectable()
export class NetworkControlVersionService {
	constructor(private readonly wakes: ControlWakeService) {}

	async bumpEdges(
		manager: EntityManager,
		edgeIds: Iterable<string>,
		generatedAt: Date
	): Promise<void> {
		const ids = [...new Set(edgeIds)];
		if (ids.length === 0) return;
		await lockRowIdsForNoKeyUpdate(manager, Edge, ids);
		const advanced = await advanceEdgeRouteTables(manager, ids, generatedAt);
		if (advanced.length === 0) return;
		const unitOfWork = manager.getUnitOfWork();
		for (const { id, routeTableVersion } of advanced) {
			const managed = unitOfWork.getById(Edge, id);
			if (managed) {
				managed.routeTableVersion = routeTableVersion;
				managed.routeTableGeneratedAt = generatedAt;
			}
		}
		this.wakes.notifyAfterCommit(
			manager,
			NETWORK_WAKE_TOPIC.EDGE_ROUTES,
			advanced.map(({ id }) => id)
		);
	}

	async bumpServiceHosts(
		manager: EntityManager,
		serviceId: string
	): Promise<void> {
		await this.bumpEdges(
			manager,
			await serviceHostEdgeIds(manager, serviceId),
			await databaseNow(manager)
		);
	}

	async bumpMachines(
		manager: EntityManager,
		machineIds: Iterable<string>,
		generatedAt: Date
	): Promise<void> {
		const ids = [...new Set(machineIds)];
		if (ids.length === 0) return;
		await lockRowIdsForNoKeyUpdate(manager, Machine, ids);
		const advanced = await advanceMachineTunnelPlans(manager, ids, generatedAt);
		if (advanced.length === 0) return;
		const unitOfWork = manager.getUnitOfWork();
		for (const { id, tunnelPlanVersion } of advanced) {
			const managed = unitOfWork.getById(Machine, id);
			if (managed) {
				managed.tunnelPlanVersion = tunnelPlanVersion;
				managed.tunnelPlanGeneratedAt = generatedAt;
			}
		}
		this.wakes.notifyAfterCommit(
			manager,
			NETWORK_WAKE_TOPIC.MACHINE_TUNNEL_PLAN,
			advanced.map(({ id }) => id)
		);
	}
}
