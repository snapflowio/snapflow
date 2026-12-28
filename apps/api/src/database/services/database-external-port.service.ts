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
import { DATABASE_ENGINE_PROFILES } from '@snapflow/schemas/database/constants/database-engine.constants';
import { ServicePortProtocol } from '@snapflow/schemas/service/enums/service-port-protocol.enum';
import { publicPortEndpoint } from '../../networking/queries/public-port-endpoint.query';
import type { ServicePort } from '../../service/entities/service-port.entity';
import { ServicePortService } from '../../service/services/configuration/service-port.service';
import { ServiceService } from '../../service/services/service.service';
import { DATABASE_ENGINES } from '../engines/database-engines';
import type { Database } from '../entities/database.entity';
import type { DatabaseEndpoint } from '../types/database-engine.types';
import { tlsServed } from '../utils/database-tls-state.util';
import type { DatabaseRecord } from './database.service';

function externalTargetPort(record: DatabaseRecord): number {
	const { engine } = record.database;
	const { tls } = DATABASE_ENGINES[engine];
	return tls && tlsServed(record)
		? tls.port
		: DATABASE_ENGINE_PROFILES[engine].port;
}

function engineTargetPorts({ engine }: Database): ReadonlySet<number> {
	const { tls } = DATABASE_ENGINES[engine];
	const { port } = DATABASE_ENGINE_PROFILES[engine];
	return new Set(tls ? [port, tls.port] : [port]);
}

@Injectable()
export class DatabaseExternalPortService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly ports: ServicePortService
	) {}

	async find(record: DatabaseRecord): Promise<ServicePort | null> {
		const [open] = await this.openPorts(record);
		return open ?? null;
	}

	async endpoint(record: DatabaseRecord): Promise<DatabaseEndpoint | null> {
		const port = await this.find(record);
		return (
			port && publicPortEndpoint(this.entityManager.fork(), port.reservationId)
		);
	}

	save(record: DatabaseRecord, externalPort: number | null): Promise<void> {
		const { id, organizationId } = record.service;
		return this.entityManager.transactional(async (manager) => {
			await this.services.require(
				manager,
				organizationId,
				id,
				LockMode.PESSIMISTIC_WRITE
			);
			const open = await this.openPorts(record);
			if (externalPort === null) {
				for (const port of open) {
					await this.ports.remove(organizationId, port.id);
				}
				return;
			}
			const [current] = open;
			if (current) {
				await this.ports.update(organizationId, current.id, {
					publishedPort: externalPort,
				});
				return;
			}
			await this.ports.create(organizationId, id, {
				publishedPort: externalPort,
				targetPort: externalTargetPort(record),
				protocol: ServicePortProtocol.TCP,
			});
		});
	}

	async retarget(record: DatabaseRecord): Promise<void> {
		const target = externalTargetPort(record);
		for (const port of await this.openPorts(record)) {
			if (port.targetPort !== target) {
				await this.ports.update(record.service.organizationId, port.id, {
					targetPort: target,
				});
			}
		}
	}

	private async openPorts({
		service,
		database,
	}: DatabaseRecord): Promise<ServicePort[]> {
		const targets = engineTargetPorts(database);
		const ports = await this.ports.listForService(
			service.organizationId,
			service.id
		);
		return ports.filter(
			({ targetPort, protocol }) =>
				targets.has(targetPort) && protocol === ServicePortProtocol.TCP
		);
	}
}
