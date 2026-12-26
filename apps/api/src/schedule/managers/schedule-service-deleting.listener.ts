/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { DeploymentRunService } from '../../deployment/services/deployment-run.service';
import { ServiceEvents } from '../../service/constants/service-events.constants';
import type { ServiceDeletingEvent } from '../../service/events/service-deleting.event';
import { SCHEDULE_REASON } from '../constants/schedule.constants';
import { Schedule } from '../entities/schedule.entity';

@Injectable()
export class ScheduleServiceDeletingListener {
	constructor(private readonly runs: DeploymentRunService) {}

	@OnAsyncEvent({ event: ServiceEvents.DELETING })
	async handleServiceDeleting({
		manager,
		service,
	}: ServiceDeletingEvent): Promise<void> {
		const schedules = await manager.find(
			Schedule,
			{ serviceId: service.id },
			{ fields: ['id'] }
		);
		await this.runs.discard(
			manager,
			schedules.map(({ id }) => ({ kind: DeploymentOwnerKind.SCHEDULE, id })),
			SCHEDULE_REASON.SERVICE_DELETED
		);
	}
}
