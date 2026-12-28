/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { CommittedEventPublisher } from '../../infra/database/services/committed-event-publisher.service';
import { WorkloadPersistenceEvents } from '../../workload/constants/workload-persistence-events.constants';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import type { WorkloadPersistedEvent } from '../../workload/events/workload-persisted.event';
import type { WorkloadPersistedUpdateEvent } from '../../workload/events/workload-persisted-update.event';
import { ServiceEvents } from '../constants/service-events.constants';
import { ServiceReplicasChangedEvent } from '../events/service-replicas-changed.event';
import { ServiceRuntimeStateService } from '../services/runtime/service-runtime-state.service';

@Injectable()
export class ServiceRuntimeStateListener {
	constructor(
		private readonly committedEvents: CommittedEventPublisher,
		private readonly runtimeStates: ServiceRuntimeStateService
	) {}

	@OnAsyncEvent({ event: WorkloadPersistenceEvents.CREATED })
	handleCreated(event: WorkloadPersistedEvent): void {
		this.announce(event);
	}

	@OnAsyncEvent({ event: WorkloadPersistenceEvents.UPDATED })
	handleUpdated(event: WorkloadPersistedUpdateEvent): void {
		this.announce(event);
	}

	@OnAsyncEvent({ event: ServiceEvents.REPLICAS_CHANGED })
	handleReplicasChanged({
		serviceId,
	}: ServiceReplicasChangedEvent): Promise<void> {
		return this.runtimeStates.project(serviceId);
	}

	private announce({ workload }: WorkloadPersistedEvent): void {
		if (workload.ownerKind !== WorkloadOwnerKind.SERVICE) return;
		this.committedEvents.publish(
			ServiceEvents.REPLICAS_CHANGED,
			new ServiceReplicasChangedEvent(workload.ownerId)
		);
	}
}
