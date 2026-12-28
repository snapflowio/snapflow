/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DeploymentTrigger } from '@snapflow/schemas/deployment/enums/deployment-trigger.enum';
import type { Request } from 'express';
import { OrganizationService } from '../../organization/services/organization.service';
import { SERVICE_REFRESH_TOKEN_PATTERN } from '../../service/constants/service.constants';
import { Service } from '../../service/entities/service.entity';
import type { DeployWebhookResultDto } from '../dto/auto-deploy.dto';
import { AUTO_DEPLOY_ERRORS } from '../exceptions/auto-deploy.exception';
import { DeployEventKind } from '../types/deploy-event.types';
import {
	deployEvent,
	webhookBody,
	webhookDeliveryId,
} from '../utils/webhook-payload.util';
import { AutoDeployService } from './auto-deploy.service';
import { GithubWebhookDeliveryService } from './github-webhook-delivery.service';
import { PullRequestWebhookService } from './pull-request-webhook.service';

@Injectable()
export class DeployWebhookService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly organizations: OrganizationService,
		private readonly autoDeploys: AutoDeployService,
		private readonly deliveries: GithubWebhookDeliveryService,
		private readonly pullRequests: PullRequestWebhookService
	) {}

	async receive(
		refreshToken: string,
		request: Request
	): Promise<DeployWebhookResultDto> {
		const service = SERVICE_REFRESH_TOKEN_PATTERN.test(refreshToken)
			? await this.entityManager.findOne(Service, { refreshToken })
			: null;
		if (!service) throw AUTO_DEPLOY_ERRORS.webhookNotFound();
		const event = deployEvent(request);
		const delivery = () =>
			this.deliveries.identify(
				service.organizationId,
				webhookDeliveryId(request) ?? webhookBody(request)
			);
		if (event.kind === DeployEventKind.PULL_REQUEST) {
			return this.pullRequests.receive(service, event.pullRequest, delivery());
		}
		await this.organizations.assertActive(service.organizationId);
		return event.kind === DeployEventKind.GIT_PUSH
			? this.autoDeploys.deployOnce(
					delivery(),
					service,
					event,
					DeploymentTrigger.DEPLOY_WEBHOOK
				)
			: this.autoDeploys.deploy(
					service,
					event,
					DeploymentTrigger.DEPLOY_WEBHOOK
				);
	}
}
