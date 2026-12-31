/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Edge } from '../entities/edge.entity';
import { EDGE_STATUS } from '../enums/edge-status.enum';

export async function isEdgeAddress(
	manager: EntityManager,
	address: string
): Promise<boolean> {
	const edges = await manager.find(
		Edge,
		{ status: { $in: [EDGE_STATUS.ACTIVE, EDGE_STATUS.DRAINING] } },
		{ fields: ['publicAddresses'] }
	);
	return edges.some(({ publicAddresses }) =>
		publicAddresses.some((edge) => edge.address === address)
	);
}
