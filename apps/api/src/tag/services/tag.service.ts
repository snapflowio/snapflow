/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { isUniqueViolation } from '../../common/utils/error/database-error.util';
import type { CreateTagDto, UpdateTagDto } from '../dto/tag.dto';
import { Tag } from '../entities/tag.entity';
import { TagNameTakenException } from '../exceptions/tag-name-taken.exception';
import { TagNotFoundException } from '../exceptions/tag-not-found.exception';
import { TagUsedOutOfReachException } from '../exceptions/tag-used-out-of-reach.exception';
import {
	type TagUsage,
	type TagUsageScope,
	tagUsage,
} from '../queries/tag-usage.query';

const EVERY_USE: TagUsageScope = { projectIds: null, serviceIds: null };

@Injectable()
export class TagService {
	constructor(private readonly entityManager: EntityManager) {}

	list(organizationId: string): Promise<Tag[]> {
		return this.entityManager.find(
			Tag,
			{ organizationId },
			{ orderBy: { name: QueryOrder.ASC, id: QueryOrder.ASC } }
		);
	}

	usage(
		organizationId: string,
		scope: TagUsageScope
	): Promise<Map<string, TagUsage>> {
		return tagUsage(this.entityManager, organizationId, scope);
	}

	async findOne(organizationId: string, tagId: string): Promise<Tag> {
		const tag = await this.entityManager.findOne(Tag, {
			id: tagId,
			organizationId,
		});
		if (!tag) throw new TagNotFoundException();
		return tag;
	}

	async getOrganizationId(tagId: string): Promise<string> {
		const tag = await this.entityManager.findOne(
			Tag,
			{ id: tagId },
			{ fields: ['organizationId'] }
		);
		if (!tag) throw new TagNotFoundException();
		return tag.organizationId;
	}

	create(organizationId: string, input: CreateTagDto): Promise<Tag> {
		const tag = this.entityManager.create(Tag, {
			id: randomUUID(),
			organizationId,
			name: input.name,
			color: input.color ?? null,
		});
		return this.flushUnique(tag);
	}

	async update(
		organizationId: string,
		tagId: string,
		input: UpdateTagDto,
		scope: TagUsageScope
	): Promise<Tag> {
		const tag = await this.findOne(organizationId, tagId);
		await this.assertUsesInScope(organizationId, tagId, scope);
		if (input.name !== undefined) tag.name = input.name;
		if (input.color !== undefined) tag.color = input.color;
		return this.flushUnique(tag);
	}

	async remove(
		organizationId: string,
		tagId: string,
		scope: TagUsageScope
	): Promise<void> {
		const tag = await this.findOne(organizationId, tagId);
		await this.assertUsesInScope(organizationId, tagId, scope);
		await this.entityManager.remove(tag).flush();
	}

	private async assertUsesInScope(
		organizationId: string,
		tagId: string,
		scope: TagUsageScope
	): Promise<void> {
		if (scope.projectIds === null && scope.serviceIds === null) return;
		const reachable = await this.usage(organizationId, scope);
		const all = await this.usage(organizationId, EVERY_USE);
		const own = reachable.get(tagId);
		const total = all.get(tagId);
		if (
			own?.projectCount !== total?.projectCount ||
			own?.serviceCount !== total?.serviceCount
		) {
			throw new TagUsedOutOfReachException();
		}
	}

	private async flushUnique(tag: Tag): Promise<Tag> {
		try {
			await this.entityManager.persist(tag).flush();
			return tag;
		} catch (error) {
			if (isUniqueViolation(error)) throw new TagNameTakenException();
			throw error;
		}
	}
}
