/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { ServiceRuntimeState } from '@snapflow/schemas/service/enums/service-runtime-state.enum';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import {
	SERVICE_ROUTE_ACTIVATION,
	SERVICE_ROUTE_DRAIN,
} from '../../networking/constants/service-route.constants';
import { NetworkControlVersionService } from '../../networking/services/network-control-version.service';
import { ServiceEvents } from '../../service/constants/service-events.constants';
import type { ServiceDuplicatedEvent } from '../../service/events/service-duplicated.event';
import type { ServiceReleasedEvent } from '../../service/events/service-released.event';
import type { ServiceRetiringEvent } from '../../service/events/service-retiring.event';
import type { ServiceRoutingChangedEvent } from '../../service/events/service-routing-changed.event';
import type { ServiceRuntimeStateChangedEvent } from '../../service/events/service-runtime-state-changed.event';
import { DOMAIN_ERRORS } from '../exceptions/domain.exception';
import { DomainDuplicationService } from '../services/domain-duplication.service';
import { DomainRoutingService } from '../services/domain-routing.service';

@Injectable()
export class DomainServiceListener {
	private readonly logger = new Logger(DomainServiceListener.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly routing: DomainRoutingService,
		private readonly duplication: DomainDuplicationService,
		private readonly versions: NetworkControlVersionService
	) {}

	@OnAsyncEvent({ event: ServiceEvents.RUNTIME_STATE_CHANGED })
	async handleRuntimeStateChanged({
		manager,
		service,
		previousState,
	}: ServiceRuntimeStateChangedEvent): Promise<void> {
		if (
			service.runtimeState !== ServiceRuntimeState.STOPPED &&
			previousState !== ServiceRuntimeState.STOPPED
		) {
			return;
		}
		await this.versions.bumpServiceHosts(manager, service.id);
	}

	@OnAsyncEvent({ event: ServiceEvents.ROUTING_CHANGED })
	async handleRoutingChanged({
		manager,
		service,
	}: ServiceRoutingChangedEvent): Promise<void> {
		await this.routing.sync(manager, service);
	}

	@OnAsyncEvent({ event: ServiceEvents.RELEASED })
	async handleReleased({
		service,
		workloads,
		signal,
	}: ServiceReleasedEvent): Promise<void> {
		await this.entityManager
			.fork()
			.transactional((manager) =>
				this.routing.sync(manager, service, workloads)
			);
		if (!(await this.routing.waitRouted(workloads, signal))) {
			throw DOMAIN_ERRORS.routingTimeout(
				SERVICE_ROUTE_ACTIVATION.timeoutSeconds
			);
		}
	}

	@OnAsyncEvent({ event: ServiceEvents.RETIRING })
	async handleRetiring({
		service,
		workloads,
		signal,
	}: ServiceRetiringEvent): Promise<void> {
		await this.entityManager
			.fork()
			.transactional((manager) => this.routing.sync(manager, service));
		if (!(await this.routing.waitDrained(workloads, signal))) {
			this.logger.warn(
				`The previous version of service ${service.id} still had routes after ${SERVICE_ROUTE_DRAIN.timeoutSeconds} seconds and is stopped now`
			);
		}
	}

	@OnAsyncEvent({ event: ServiceEvents.DUPLICATED })
	async handleServiceDuplicated({
		manager,
		source,
		copy,
	}: ServiceDuplicatedEvent): Promise<void> {
		await this.duplication.duplicate(manager, source, copy);
	}
}
