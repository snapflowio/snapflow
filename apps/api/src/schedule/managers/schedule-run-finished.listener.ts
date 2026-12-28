/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { addSeconds } from '../../common/utils/time.util';
import { DeploymentEvents } from '../../deployment/constants/deployment-events.constants';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import type { DeploymentStatusChangedEvent } from '../../deployment/events/deployment-status-changed.event';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { WebhookEventType } from '../../webhook/enums/webhook-event-type.enum';
import { onceWebhook } from '../../webhook/utils/resource-webhook.util';
import { publishWebhook } from '../../webhook/utils/webhook-publish.util';
import {
	SCHEDULE_FAILURE_LIMIT,
	SCHEDULE_FAILURE_REMINDER_SECONDS,
	SCHEDULE_REASON,
} from '../constants/schedule.constants';
import { Schedule } from '../entities/schedule.entity';
import { ScheduleNotifier } from '../services/schedule-notifier.service';

@Injectable()
export class ScheduleRunFinishedListener {
	constructor(private readonly notifier: ScheduleNotifier) {}

	@OnAsyncEvent({ event: DeploymentEvents.STATUS_CHANGED })
	async handleStatusChanged({
		manager,
		deployment,
	}: DeploymentStatusChangedEvent): Promise<void> {
		const { scheduleId, status } = deployment;
		if (
			!scheduleId ||
			(status !== DeploymentStatus.DONE && status !== DeploymentStatus.ERROR)
		) {
			return;
		}
		const schedule = await manager.findOne(
			Schedule,
			{ id: scheduleId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!schedule) return;
		if (status === DeploymentStatus.DONE) {
			await this.recordSuccess(manager, schedule, deployment);
		} else {
			await this.recordFailure(manager, schedule, deployment);
		}
		await manager.flush();
	}

	private async recordSuccess(
		manager: EntityManager,
		schedule: Schedule,
		deployment: Deployment
	): Promise<void> {
		const recovered = schedule.lastFailureNotifiedAt !== null;
		schedule.consecutiveFailures = 0;
		schedule.failingSince = null;
		schedule.lastFailureNotifiedAt = null;
		if (recovered) await this.notifier.notify(manager, schedule, deployment);
	}

	private async recordFailure(
		manager: EntityManager,
		schedule: Schedule,
		deployment: Deployment
	): Promise<void> {
		const now = await databaseNow(manager);
		const notifiedAt = schedule.lastFailureNotifiedAt;
		const reminderDue =
			schedule.consecutiveFailures === 0 ||
			notifiedAt === null ||
			addSeconds(notifiedAt, SCHEDULE_FAILURE_REMINDER_SECONDS) <= now;
		schedule.consecutiveFailures += 1;
		schedule.failingSince ??= now;
		const disabled =
			schedule.enabled &&
			schedule.consecutiveFailures >= SCHEDULE_FAILURE_LIMIT.CONSECUTIVE &&
			addSeconds(
				schedule.failingSince,
				SCHEDULE_FAILURE_LIMIT.MINIMUM_SPAN_SECONDS
			) <= now;
		if (disabled) await this.disable(manager, schedule, deployment);
		if (!disabled && !reminderDue) return;
		schedule.lastFailureNotifiedAt = now;
		await this.notifier.notify(manager, schedule, deployment);
	}

	private async disable(
		manager: EntityManager,
		schedule: Schedule,
		deployment: Deployment
	): Promise<void> {
		schedule.enabled = false;
		schedule.nextRunAt = null;
		schedule.disabledReason = SCHEDULE_REASON.DISABLED;
		await publishWebhook(
			manager,
			onceWebhook({
				organizationId: schedule.organizationId,
				type: WebhookEventType.SCHEDULE_DISABLED,
				resourceId: deployment.id,
				data: {
					scheduleId: schedule.id,
					organizationId: schedule.organizationId,
					serviceId: schedule.serviceId,
					name: schedule.name,
					reason: schedule.disabledReason,
				},
			})
		);
	}
}
