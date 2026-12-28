/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { NetworkControlVersionService } from '../../../networking/services/network-control-version.service';
import type { SaveServiceMaintenanceDto } from '../../dto/service-maintenance.dto';
import type { Service } from '../../entities/service.entity';
import { ServiceMaintenance } from '../../entities/service-maintenance.entity';
import { ServiceService } from '../service.service';

@Injectable()
export class ServiceMaintenanceService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly versions: NetworkControlVersionService
	) {}

	find(
		organizationId: string,
		serviceId: string
	): Promise<ServiceMaintenance | null> {
		return this.entityManager.findOne(ServiceMaintenance, {
			organizationId,
			serviceId,
		});
	}

	async save(
		organizationId: string,
		serviceId: string,
		input: SaveServiceMaintenanceDto
	): Promise<ServiceMaintenance> {
		return this.entityManager.transactional(async (manager) => {
			const service = await this.services.require(
				manager,
				organizationId,
				serviceId,
				LockMode.PESSIMISTIC_WRITE
			);
			const saved =
				(await manager.findOne(ServiceMaintenance, {
					serviceId: service.id,
				})) ??
				manager.create(ServiceMaintenance, {
					serviceId: service.id,
					organizationId,
					enabled: false,
					html: null,
				});
			manager.assign(saved, input);
			await manager.flush();
			await this.versions.bumpServiceHosts(manager, service.id);
			return saved;
		});
	}

	async copy(
		manager: EntityManager,
		source: Service,
		copy: Service
	): Promise<void> {
		const maintenance = await manager.findOne(ServiceMaintenance, {
			serviceId: source.id,
		});
		if (!maintenance) return;
		manager.create(ServiceMaintenance, {
			serviceId: copy.id,
			organizationId: copy.organizationId,
			enabled: false,
			html: maintenance.html,
		});
	}
}
