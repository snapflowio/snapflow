/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { SERVICE_PORT_LIMITS } from '@snapflow/schemas/service/constants/service-port.constants';
import { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import type { ServicePortProtocol } from '@snapflow/schemas/service/enums/service-port-protocol.enum';
import type { PublicPortReservation } from '../../../networking/entities/public-port-reservation.entity';
import { PublicPortReservationService } from '../../../networking/services/exposure/public-port-reservation.service';
import { assertServiceTargetPort } from '../../../networking/utils/exposure/user-exposure-target-port.util';
import type {
	CreateServicePortDto,
	UpdateServicePortDto,
} from '../../dto/service-port.dto';
import type { Service } from '../../entities/service.entity';
import { ServicePort } from '../../entities/service-port.entity';
import { SERVICE_ERRORS } from '../../exceptions/service-rule.exception';
import {
	type LockedServiceChild,
	lockServiceChild,
} from '../../utils/service-child.util';
import { publicPortProtocol } from '../../utils/service-port-protocol.util';
import { ServiceRoutingNotifier } from '../runtime/service-routing-notifier.service';
import { ServiceService } from '../service.service';

@Injectable()
export class ServicePortService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly services: ServiceService,
		private readonly reservations: PublicPortReservationService,
		private readonly routing: ServiceRoutingNotifier
	) {}

	list(
		manager: EntityManager,
		organizationId: string,
		serviceId: string
	): Promise<ServicePort[]> {
		return manager.find(
			ServicePort,
			{ organizationId, serviceId },
			{ orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } }
		);
	}

	listForService(
		organizationId: string,
		serviceId: string
	): Promise<ServicePort[]> {
		return this.list(this.entityManager, organizationId, serviceId);
	}

	create(
		organizationId: string,
		serviceId: string,
		input: CreateServicePortDto
	): Promise<ServicePort> {
		return this.entityManager.transactional(async (manager) => {
			const service = await this.services.require(
				manager,
				organizationId,
				serviceId,
				LockMode.PESSIMISTIC_WRITE
			);
			assertTargetPort(service, input.targetPort);
			const servicePort = await this.open(manager, service, input, false);
			await this.routing.changed(manager, service);
			return servicePort;
		});
	}

	syncDeclared(
		{ organizationId, id }: Service,
		declared: readonly CreateServicePortDto[]
	): Promise<void> {
		return this.entityManager.fork().transactional(async (manager) => {
			const service = await this.services.require(
				manager,
				organizationId,
				id,
				LockMode.PESSIMISTIC_WRITE
			);
			const ports = await this.list(manager, organizationId, service.id);
			const wanted = new Map(declared.map((port) => [targetKey(port), port]));
			const withdrawn = new Set(
				ports.filter((port) => {
					const wish = wanted.get(targetKey(port));
					return (
						port.declared &&
						(!wish || (wish.publishedPort ?? null) !== port.requestedPort)
					);
				})
			);
			for (const port of ports) {
				if (!withdrawn.has(port)) wanted.delete(targetKey(port));
			}
			if (withdrawn.size === 0 && wanted.size === 0) return;
			keepPublishedPorts(withdrawn, wanted);
			manager.remove([...withdrawn]);
			await manager.flush();
			const replaced = [...withdrawn].map(({ reservationId }) => reservationId);
			for (const port of wanted.values()) {
				await this.open(manager, service, port, true, replaced);
			}
			await this.routing.changed(manager, service);
			for (const reservationId of replaced) {
				await this.reservations.releaseById(manager, reservationId);
			}
		});
	}

	update(
		organizationId: string,
		portId: string,
		input: UpdateServicePortDto
	): Promise<ServicePort> {
		return this.entityManager.transactional(async (manager) => {
			const { service, child: servicePort } = await this.lock(
				manager,
				organizationId,
				portId
			);
			if (input.targetPort !== undefined) {
				assertTargetPort(service, input.targetPort);
			}
			const previousReservationId = servicePort.reservationId;
			const protocol = input.protocol ?? servicePort.protocol;
			const publishedPort = input.publishedPort ?? servicePort.publishedPort;
			const moves =
				protocol !== servicePort.protocol ||
				publishedPort !== servicePort.publishedPort;
			if (moves) {
				const reservation = await this.reserve(
					manager,
					organizationId,
					protocol,
					publishedPort,
					[previousReservationId]
				);
				servicePort.reservationId = reservation.id;
				servicePort.publishedPort = reservation.port;
			}
			servicePort.declared = false;
			servicePort.protocol = protocol;
			servicePort.targetPort = input.targetPort ?? servicePort.targetPort;
			if (input.serviceName !== undefined) {
				servicePort.serviceName = input.serviceName;
			}
			await manager.flush();
			await this.routing.changed(manager, service);
			if (moves) {
				await this.reservations.releaseById(manager, previousReservationId);
			}
			return servicePort;
		});
	}

	remove(organizationId: string, portId: string): Promise<void> {
		return this.entityManager.transactional(async (manager) => {
			const { service, child: servicePort } = await this.lock(
				manager,
				organizationId,
				portId
			);
			await manager.remove(servicePort).flush();
			await this.routing.changed(manager, service);
			await this.reservations.releaseById(manager, servicePort.reservationId);
		});
	}

	async copy(
		manager: EntityManager,
		source: Service,
		copy: Service
	): Promise<void> {
		const ports = await this.list(manager, source.organizationId, source.id);
		for (const { publishedPort, targetPort, protocol, ...port } of ports) {
			const reservation = await this.reserve(
				manager,
				copy.organizationId,
				protocol,
				publishedPort
			);
			manager.create(ServicePort, {
				id: randomUUID(),
				organizationId: copy.organizationId,
				serviceId: copy.id,
				reservationId: reservation.id,
				publishedPort: reservation.port,
				requestedPort: port.requestedPort,
				targetPort,
				protocol,
				serviceName: port.serviceName,
				declared: port.declared,
				createdAt: port.createdAt,
			});
		}
	}

	async releaseForService(
		manager: EntityManager,
		serviceId: string
	): Promise<void> {
		const ports = await manager.find(
			ServicePort,
			{ serviceId },
			{ fields: ['reservationId'], disableIdentityMap: true }
		);
		for (const { reservationId } of ports) {
			await this.reservations.releaseById(manager, reservationId);
		}
	}

	private async open(
		manager: EntityManager,
		{ id: serviceId, organizationId }: Service,
		input: CreateServicePortDto,
		declared: boolean,
		replacedReservationIds: readonly string[] = []
	): Promise<ServicePort> {
		const count = await manager.count(ServicePort, { serviceId });
		if (count >= SERVICE_PORT_LIMITS.MAXIMUM_PORTS_PER_SERVICE) {
			throw SERVICE_ERRORS.tooManyPorts();
		}
		const reservation = await this.reserve(
			manager,
			organizationId,
			input.protocol,
			input.publishedPort ?? input.targetPort,
			replacedReservationIds
		);
		const servicePort = manager.create(ServicePort, {
			id: randomUUID(),
			organizationId,
			serviceId,
			reservationId: reservation.id,
			publishedPort: reservation.port,
			requestedPort: input.publishedPort ?? null,
			targetPort: input.targetPort,
			protocol: input.protocol,
			serviceName: input.serviceName ?? null,
			declared,
		});
		await manager.flush();
		return servicePort;
	}

	private reserve(
		manager: EntityManager,
		organizationId: string,
		protocol: ServicePortProtocol,
		preferredPort: number,
		replacedReservationIds: readonly string[] = []
	): Promise<PublicPortReservation> {
		return this.reservations.reserve(manager, {
			organizationId,
			exposureId: null,
			protocol: publicPortProtocol(protocol),
			preferredPort,
			replacedReservationIds,
		});
	}

	private lock(
		manager: EntityManager,
		organizationId: string,
		portId: string
	): Promise<LockedServiceChild<ServicePort>> {
		return lockServiceChild(manager, this.services, {
			entity: ServicePort,
			where: { id: portId, organizationId },
			notFound: SERVICE_ERRORS.portNotFound,
		});
	}
}

function keepPublishedPorts(
	withdrawn: Set<ServicePort>,
	wanted: Map<string, CreateServicePortDto>
): void {
	for (const [key, wish] of wanted) {
		const kept = [...withdrawn].find(
			({ protocol, publishedPort }) =>
				protocol === wish.protocol &&
				publishedPort === (wish.publishedPort ?? wish.targetPort)
		);
		if (!kept) continue;
		kept.targetPort = wish.targetPort;
		kept.serviceName = wish.serviceName ?? null;
		kept.requestedPort = wish.publishedPort ?? null;
		withdrawn.delete(kept);
		wanted.delete(key);
	}
}

function assertTargetPort({ kind }: Service, targetPort: number): void {
	if (kind !== ServiceKind.COMPOSE) assertServiceTargetPort(targetPort);
}

function targetKey({
	targetPort,
	protocol,
	serviceName,
}: Pick<CreateServicePortDto, 'targetPort' | 'protocol'> & {
	serviceName?: string | null;
}): string {
	return JSON.stringify([serviceName ?? null, targetPort, protocol]);
}
