/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { ApplicationModule } from '../application/application.module';
import { AuditModule } from '../audit/audit.module';
import { ComposeModule } from '../compose/compose.module';
import { DeploymentModule } from '../deployment/deployment.module';
import { GitProviderModule } from '../git-provider/git-provider.module';
import { GitSourceModule } from '../git-source/git-source.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { OrganizationModule } from '../organization/organization.module';
import { PreviewDeploymentModule } from '../preview-deployment/preview-deployment.module';
import { ServiceModule } from '../service/service.module';
import { ApplicationDeployWebhookController } from './controllers/application-deploy-webhook.controller';
import { ComposeDeployWebhookController } from './controllers/compose-deploy-webhook.controller';
import { DeployWebhookController } from './controllers/deploy-webhook.controller';
import { GithubWebhookController } from './controllers/github-webhook.controller';
import { TagDeployController } from './controllers/tag-deploy.controller';
import { AutoDeployService } from './services/auto-deploy.service';
import { DeployWebhookService } from './services/deploy-webhook.service';
import { DeployWebhookUrlService } from './services/deploy-webhook-url.service';
import { GithubWebhookService } from './services/github-webhook.service';
import { GithubWebhookDeliveryService } from './services/github-webhook-delivery.service';
import { PullRequestWebhookService } from './services/pull-request-webhook.service';
import { TagDeployService } from './services/tag-deploy.service';

@Module({
	imports: [
		ApplicationModule,
		AuditModule,
		ComposeModule,
		DeploymentModule,
		GitProviderModule,
		GitSourceModule,
		OrganizationModule,
		PreviewDeploymentModule,
		RedisConnectionModule,
		ServiceModule,
	],
	controllers: [
		ApplicationDeployWebhookController,
		ComposeDeployWebhookController,
		DeployWebhookController,
		GithubWebhookController,
		TagDeployController,
	],
	providers: [
		AutoDeployService,
		DeployWebhookService,
		DeployWebhookUrlService,
		GithubWebhookService,
		TagDeployService,
		GithubWebhookDeliveryService,
		PullRequestWebhookService,
	],
})
export class AutoDeployModule {}
