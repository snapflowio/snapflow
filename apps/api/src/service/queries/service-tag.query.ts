/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { TagDto } from '../../tag/dto/tag.dto';
import { tagsByOwner } from '../../tag/queries/linked-tag.query';
import { ServiceTag } from '../entities/service-tag.entity';

export async function tagsByService(
	manager: EntityManager,
	serviceIds: readonly string[]
): Promise<Map<string, TagDto[]>> {
	const links = await manager.find(ServiceTag, {
		serviceId: { $in: [...serviceIds] },
	});
	return tagsByOwner(
		manager,
		links.map(({ serviceId, tagId }) => ({ ownerId: serviceId, tagId }))
	);
}
