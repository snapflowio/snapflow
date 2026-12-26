/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { workloadDisplayName } from '../../usage/queries/usage-attribution.query';
import { Workload } from '../../workload/entities/workload.entity';
import type { AbuseResource } from '../dto/abuse-appeal.dto';
import type { AbuseCase } from '../entities/abuse-case.entity';

export async function abuseResource(
	manager: EntityManager,
	{
		ownerKind,
		ownerId,
		workloadId,
	}: Pick<AbuseCase, 'ownerKind' | 'ownerId' | 'workloadId'>
): Promise<AbuseResource> {
	const workload = await manager.findOne(
		Workload,
		{ id: workloadId },
		{ fields: ['name', 'ownerKind', 'ownerId'] }
	);
	return {
		kind: ownerKind,
		id: ownerId,
		name: workload ? await workloadDisplayName(manager, workload) : ownerId,
	};
}
