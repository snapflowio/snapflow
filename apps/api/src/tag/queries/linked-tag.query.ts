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
import { type TagDto, toTagDto } from '../dto/tag.dto';
import { Tag } from '../entities/tag.entity';

export interface TagLink {
	ownerId: string;
	tagId: string;
}

export async function tagsByOwner(
	manager: EntityManager,
	links: readonly TagLink[]
): Promise<Map<string, TagDto[]>> {
	const tagsOfOwner = new Map<string, TagDto[]>();
	if (links.length === 0) return tagsOfOwner;
	const ownersOfTag = new Map<string, string[]>();
	for (const { tagId, ownerId } of links) {
		ownersOfTag.set(tagId, [...(ownersOfTag.get(tagId) ?? []), ownerId]);
	}
	const tags = await manager.find(
		Tag,
		{ id: { $in: [...ownersOfTag.keys()] } },
		{ orderBy: { name: QueryOrder.ASC, id: QueryOrder.ASC } }
	);
	for (const tag of tags) {
		for (const ownerId of ownersOfTag.get(tag.id) ?? []) {
			const ownerTags = tagsOfOwner.get(ownerId) ?? [];
			ownerTags.push(toTagDto(tag));
			tagsOfOwner.set(ownerId, ownerTags);
		}
	}
	return tagsOfOwner;
}

export async function organizationHasTags(
	manager: EntityManager,
	organizationId: string,
	tagIds: readonly string[]
): Promise<boolean> {
	const found = await manager.count(Tag, {
		id: { $in: [...tagIds] },
		organizationId,
	});
	return found === tagIds.length;
}
