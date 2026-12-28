/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { TagDto } from '../../../tag/dto/tag.dto';
import { organizationHasTags } from '../../../tag/queries/linked-tag.query';
import { publishWebhook } from '../../../webhook/utils/webhook-publish.util';
import { ServiceTag } from '../../entities/service-tag.entity';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import { tagsByService } from '../../queries/service-tag.query';
import { serviceUpdatedWebhook } from '../../utils/service-webhook.util';
import { ServiceService } from '../service.service';

@Injectable()
export class ServiceTagService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService
	) {}

	async list(serviceId: string): Promise<TagDto[]> {
		const tags = await tagsByService(this.entityManager, [serviceId]);
		return tags.get(serviceId) ?? [];
	}

	replace(
		organizationId: string,
		serviceId: string,
		tagIds: readonly string[]
	): Promise<TagDto[]> {
		return this.entityManager.transactional(async (manager) => {
			const service = await this.services.require(
				manager,
				organizationId,
				serviceId,
				LockMode.PESSIMISTIC_WRITE
			);
			if (!(await organizationHasTags(manager, organizationId, tagIds))) {
				throw SERVICE_ERRORS.tagsNotFound();
			}
			await manager.nativeDelete(ServiceTag, { serviceId: service.id });
			for (const tagId of tagIds) {
				manager.create(ServiceTag, {
					id: randomUUID(),
					serviceId: service.id,
					tagId,
				});
			}
			await manager.flush();
			await publishWebhook(manager, serviceUpdatedWebhook(service));
			const tags = await tagsByService(manager, [service.id]);
			return tags.get(service.id) ?? [];
		});
	}
}
