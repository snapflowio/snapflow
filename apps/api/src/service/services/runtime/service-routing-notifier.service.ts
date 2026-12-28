/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Workload } from '../../../workload/entities/workload.entity';
import { ServiceEvents } from '../../constants/service-events.constants';
import type { Service } from '../../entities/service.entity';
import { ServiceReleasedEvent } from '../../events/service-released.event';
import { ServiceRetiringEvent } from '../../events/service-retiring.event';
import { ServiceRoutingChangedEvent } from '../../events/service-routing-changed.event';

@Injectable()
export class ServiceRoutingNotifier {
	constructor(private readonly eventEmitter: EventEmitter2) {}

	async changed(manager: EntityManager, service: Service): Promise<void> {
		await this.eventEmitter.emitAsync(
			ServiceEvents.ROUTING_CHANGED,
			new ServiceRoutingChangedEvent(manager, service)
		);
	}

	async released(
		service: Service,
		workloads: readonly Workload[],
		signal: AbortSignal
	): Promise<void> {
		await this.eventEmitter.emitAsync(
			ServiceEvents.RELEASED,
			new ServiceReleasedEvent(service, workloads, signal)
		);
	}

	async retiring(
		service: Service,
		workloads: readonly Workload[],
		signal: AbortSignal
	): Promise<void> {
		await this.eventEmitter.emitAsync(
			ServiceEvents.RETIRING,
			new ServiceRetiringEvent(service, workloads, signal)
		);
	}
}
