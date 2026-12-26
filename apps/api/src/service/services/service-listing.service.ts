/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type FilterQuery, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { containsPattern } from '../../common/utils/pagination/like-pattern.util';
import { servicesOnMachines } from '../../environment/queries/environment-machine.query';
import {
	type ListServicesQueryDto,
	type ServiceListItemDto,
	type ServicePageDto,
	toServiceListItemDto,
} from '../dto/service-list.dto';
import { Service } from '../entities/service.entity';
import { ServiceTag } from '../entities/service-tag.entity';
import { serviceListingDetails } from '../queries/service-listing.query';
import { tagsByService } from '../queries/service-tag.query';

@Injectable()
export class ServiceListingService {
	constructor(private readonly entityManager: EntityManager) {}

	async list(
		organizationId: string,
		query: ListServicesQueryDto,
		scopedServiceIds: readonly string[] | null
	): Promise<ServicePageDto> {
		const page = await findCursorPage(this.entityManager, Service, {
			where: {
				$and: [
					{ organizationId },
					...(scopedServiceIds ? [{ id: { $in: [...scopedServiceIds] } }] : []),
					...(await this.conditions(organizationId, query)),
				],
			},
			orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC },
			limit: query.limit,
			cursor: query.cursor,
		});
		return { ...page, items: await this.present(page.items) };
	}

	private async conditions(
		organizationId: string,
		query: ListServicesQueryDto
	): Promise<FilterQuery<Service>[]> {
		const conditions: FilterQuery<Service>[] = [];
		if (query.environmentId) {
			conditions.push({ environmentId: query.environmentId });
		}
		if (query.kinds) conditions.push({ kind: { $in: query.kinds } });
		if (query.statuses) conditions.push({ status: { $in: query.statuses } });
		if (query.runtimeStates) {
			conditions.push({ runtimeState: { $in: query.runtimeStates } });
		}
		const term = query.q?.trim();
		if (term) {
			const pattern = { $ilike: containsPattern(term) };
			conditions.push({
				$or: [
					{ name: pattern },
					{ appName: pattern },
					{ description: pattern },
				],
			});
		}
		if (query.machineIds) {
			const serviceIds = await servicesOnMachines(
				this.entityManager,
				organizationId,
				query.machineIds
			);
			conditions.push({ id: { $in: serviceIds } });
		}
		if (query.tagIds) {
			const links = await this.entityManager.find(ServiceTag, {
				tagId: { $in: query.tagIds },
			});
			conditions.push({ id: { $in: links.map(({ serviceId }) => serviceId) } });
		}
		return conditions;
	}

	private async present(
		services: readonly Service[]
	): Promise<ServiceListItemDto[]> {
		const serviceIds = services.map(({ id }) => id);
		const [details, tags] = await Promise.all([
			serviceListingDetails(this.entityManager, serviceIds),
			tagsByService(this.entityManager, serviceIds),
		]);
		return services.flatMap((service) => {
			const detail = details.get(service.id);
			return detail
				? [toServiceListItemDto(service, detail, tags.get(service.id) ?? [])]
				: [];
		});
	}
}
