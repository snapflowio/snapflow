/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { ApplicationModule } from '../application/application.module';
import { AuditModule } from '../audit/audit.module';
import { DeploymentModule } from '../deployment/deployment.module';
import { DomainModule } from '../domain/domain.module';
import { GitProviderModule } from '../git-provider/git-provider.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { LocationModule } from '../location/location.module';
import { NetworkingModule } from '../networking/networking.module';
import { OrganizationModule } from '../organization/organization.module';
import { RegistryModule } from '../registry/registry.module';
import { ServiceModule } from '../service/service.module';
import { SettingsModule } from '../settings/settings.module';
import { WorkloadModule } from '../workload/workload.module';
import { PreviewDeploymentController } from './controllers/preview-deployment.controller';
import { PreviewDeployment } from './entities/preview-deployment.entity';
import { PreviewDeploymentStatusListener } from './managers/preview-deployment-status.listener';
import { PreviewServiceListener } from './managers/preview-service.listener';
import { ClosedPullRequestService } from './services/closed-pull-request.service';
import { PreviewCommentService } from './services/preview-comment.service';
import { PreviewDeploymentHandler } from './services/preview-deployment.handler';
import { PreviewDeploymentService } from './services/preview-deployment.service';
import { PreviewRecoveryService } from './services/preview-recovery.service';
import { PreviewRemovalService } from './services/preview-removal.service';
import { PreviewRolloutService } from './services/preview-rollout.service';
import { PreviewRoutingService } from './services/preview-routing.service';
import { PullRequestPreviewService } from './services/pull-request-preview.service';
import { PullRequestStateService } from './services/pull-request-state.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([PreviewDeployment]),
		ApplicationModule,
		AuditModule,
		DeploymentModule,
		DomainModule,
		GitProviderModule,
		NetworkingModule,
		LocationModule,
		OrganizationModule,
		RedisConnectionModule,
		RegistryModule,
		ServiceModule,
		SettingsModule,
		WorkloadModule,
	],
	controllers: [PreviewDeploymentController],
	providers: [
		ClosedPullRequestService,
		PreviewCommentService,
		PreviewDeploymentHandler,
		PreviewDeploymentService,
		PreviewDeploymentStatusListener,
		PreviewRecoveryService,
		PreviewRemovalService,
		PreviewRolloutService,
		PreviewRoutingService,
		PreviewServiceListener,
		PullRequestPreviewService,
		PullRequestStateService,
	],
	exports: [
		ClosedPullRequestService,
		PreviewRecoveryService,
		PreviewRemovalService,
		PullRequestPreviewService,
	],
})
export class PreviewDeploymentModule {}
