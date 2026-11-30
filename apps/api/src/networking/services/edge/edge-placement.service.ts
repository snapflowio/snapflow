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
import { addMilliseconds } from '../../../common/utils/time.util';
import { EDGE_REACHABILITY } from '../../constants/edge.constants';
import { NETWORKING_RECONCILIATION } from '../../constants/networking.constants';
import { Edge } from '../../entities/edge.entity';
import type { Exposure } from '../../entities/exposure.entity';
import { selectEdgeId } from '../../queries/edge-placement.query';

@Injectable()
export class EdgePlacementService {
	async select(
		manager: EntityManager,
		exposure: Exposure,
		machineId: string,
		observedAt: Date,
		preferredEdgeId?: string
	): Promise<Edge | null> {
		const edgeId = await selectEdgeId(manager, {
			machineId,
			protocol: exposure.protocol,
			observedAt,
			heartbeatAfter: addMilliseconds(
				observedAt,
				-NETWORKING_RECONCILIATION.edgeHeartbeatMaximumAgeMilliseconds
			),
			reachableAfter: addMilliseconds(
				observedAt,
				-EDGE_REACHABILITY.maximumAgeMilliseconds
			),
			preferredEdgeId: preferredEdgeId ?? null,
		});
		return edgeId
			? manager.findOne(Edge, { id: edgeId }, { refresh: true })
			: null;
	}
}
