/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type EntityClass, type FilterQuery, LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import type { Service } from '../entities/service.entity';
import type { ServiceService } from '../services/service.service';

interface ServiceChild {
	id: string;
	organizationId: string;
	serviceId: string;
}

export interface ServiceChildLookup<Child extends ServiceChild> {
	entity: EntityClass<Child>;
	where: FilterQuery<Child> & Pick<ServiceChild, 'id' | 'organizationId'>;
	notFound: () => Error;
}

export interface LockedServiceChild<Child extends ServiceChild> {
	service: Service;
	child: Child;
}

export async function lockServiceChild<Child extends ServiceChild>(
	manager: EntityManager,
	services: ServiceService,
	{ entity, where, notFound }: ServiceChildLookup<Child>
): Promise<LockedServiceChild<Child>> {
	const found = await manager.findOne(entity, where);
	if (!found) throw notFound();
	const service = await services.require(
		manager,
		where.organizationId,
		found.serviceId,
		LockMode.PESSIMISTIC_WRITE
	);
	const child = await manager.findOne(entity, where, { refresh: true });
	if (!child) throw notFound();
	return { service, child };
}
