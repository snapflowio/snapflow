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
import { ServiceEvents } from '../constants/service-events.constants';
import type { ServiceDeletingEvent } from '../events/service-deleting.event';
import { ServicePortService } from '../services/configuration/service-port.service';

@Injectable()
export class ServicePortDeletingListener {
	constructor(private readonly ports: ServicePortService) {}

	@OnAsyncEvent({ event: ServiceEvents.DELETING })
	async handleServiceDeleting({
		manager,
		service,
	}: ServiceDeletingEvent): Promise<void> {
		await this.ports.releaseForService(manager, service.id);
	}
}
