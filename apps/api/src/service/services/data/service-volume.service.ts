/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { posix } from 'node:path';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ServiceMountType } from '@snapflow/schemas/service/enums/service-mount-type.enum';
import type { Service } from '../../entities/service.entity';
import { ServiceMount } from '../../entities/service-mount.entity';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import type { ServiceVolume } from '../../types/service-volume.types';
import { ServiceService } from '../service.service';
import { ServiceKindRegistry } from '../service-kind.registry';

@Injectable()
export class ServiceVolumeService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly kinds: ServiceKindRegistry
	) {}

	async listForService(
		organizationId: string,
		serviceId: string
	): Promise<ServiceVolume[]> {
		return this.list(
			this.entityManager,
			await this.services.require(this.entityManager, organizationId, serviceId)
		);
	}

	async require(
		manager: EntityManager,
		service: Service,
		name: string
	): Promise<ServiceVolume> {
		const volumes = await this.list(manager, service);
		const volume = volumes.find((candidate) => candidate.name === name);
		if (!volume) throw SERVICE_ERRORS.volumeNotFound(name);
		return volume;
	}

	async list(
		manager: EntityManager,
		service: Service
	): Promise<ServiceVolume[]> {
		const kind = this.kinds.kindVolumes(service.kind);
		const mounts = await manager.find(ServiceMount, {
			serviceId: service.id,
			type: ServiceMountType.VOLUME,
		});
		const names = new Set([
			...mounts.flatMap(({ volumeName }) => volumeName ?? []),
			...((await kind?.declared(service)) ?? []),
		]);
		return [...names].sort().map((name) => ({
			name,
			path: posix.join(kind?.directory ?? '', name),
		}));
	}
}
