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
import { ServiceEvents } from '../../service/constants/service-events.constants';
import type { ServiceDeletingEvent } from '../../service/events/service-deleting.event';
import type { ServiceRoutingChangedEvent } from '../../service/events/service-routing-changed.event';
import { PreviewRemovalService } from '../services/preview-removal.service';
import { PreviewRoutingService } from '../services/preview-routing.service';

@Injectable()
export class PreviewServiceListener {
	constructor(
		private readonly removals: PreviewRemovalService,
		private readonly routing: PreviewRoutingService
	) {}

	@OnAsyncEvent({ event: ServiceEvents.ROUTING_CHANGED })
	handleRoutingChanged({
		manager,
		service,
	}: ServiceRoutingChangedEvent): Promise<void> {
		return this.routing.syncForService(manager, service.id);
	}

	@OnAsyncEvent({ event: ServiceEvents.DELETING })
	handleServiceDeleting({
		manager,
		service,
	}: ServiceDeletingEvent): Promise<void> {
		return this.removals.discardForService(manager, service);
	}
}
