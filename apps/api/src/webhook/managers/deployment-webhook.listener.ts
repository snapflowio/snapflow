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
import { DeploymentEvents } from '../../deployment/constants/deployment-events.constants';
import type { DeploymentStatusChangedEvent } from '../../deployment/events/deployment-status-changed.event';
import { runWebhook } from '../utils/run-webhook.util';
import { publishWebhook } from '../utils/webhook-publish.util';

@Injectable()
export class DeploymentWebhookListener {
	@OnAsyncEvent({ event: DeploymentEvents.STATUS_CHANGED })
	async handleDeploymentStatusChanged({
		manager,
		deployment,
	}: DeploymentStatusChangedEvent): Promise<void> {
		const publication = await runWebhook(manager, deployment);
		if (publication) await publishWebhook(manager, publication);
	}
}
