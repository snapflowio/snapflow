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
import { DiscoveryModule } from '@nestjs/core';
import { BillingModule } from '../billing/billing.module';
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { LocationModule } from '../location/location.module';
import { LogModule } from '../log/log.module';
import { MachineJobModule } from '../machine-job/machine-job.module';
import { OrganizationModule } from '../organization/organization.module';
import { RegistryModule } from '../registry/registry.module';
import { DeploymentController } from './controllers/deployment.controller';
import { RollbackController } from './controllers/rollback.controller';
import { ServiceDeploymentController } from './controllers/service-deployment.controller';
import { Deployment } from './entities/deployment.entity';
import { DeploymentCommand } from './entities/deployment-command.entity';
import { Rollback } from './entities/rollback.entity';
import { DeploymentServiceDeletingListener } from './managers/deployment-service-deleting.listener';
import { DeploymentService } from './services/deployment.service';
import { DeploymentContextFactory } from './services/deployment-context.factory';
import { DeploymentJobProjector } from './services/deployment-job.projector';
import { DeploymentLogService } from './services/deployment-log.service';
import { DeploymentQueueService } from './services/deployment-queue.service';
import { DeploymentRecordService } from './services/deployment-record.service';
import { DeploymentRemovalService } from './services/deployment-removal.service';
import { DeploymentRetentionService } from './services/deployment-retention.service';
import { DeploymentRunService } from './services/deployment-run.service';
import { DeploymentRunnerService } from './services/deployment-runner.service';
import { DeploymentStepRegistry } from './services/deployment-step-registry.service';
import { DeploymentTransitionService } from './services/deployment-transition.service';
import { RollbackService } from './services/rollback.service';
import { RollbackConfigCipher } from './services/rollback-config-cipher.service';
import { RollbackCopyService } from './services/rollback-copy.service';
import { RollbackImageService } from './services/rollback-image.service';
import { RollbackRemovalService } from './services/rollback-removal.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([Deployment, DeploymentCommand, Rollback]),
		BillingModule,
		DiscoveryModule,
		EncryptionModule,
		LocationModule,
		OrganizationModule,
		LogModule,
		MachineJobModule,
		RedisConnectionModule,
		RegistryModule,
	],
	controllers: [
		DeploymentController,
		RollbackController,
		ServiceDeploymentController,
	],
	providers: [
		DeploymentContextFactory,
		DeploymentJobProjector,
		DeploymentLogService,
		DeploymentQueueService,
		DeploymentRecordService,
		DeploymentRemovalService,
		DeploymentRetentionService,
		DeploymentRunService,
		DeploymentRunnerService,
		DeploymentService,
		DeploymentServiceDeletingListener,
		DeploymentStepRegistry,
		DeploymentTransitionService,
		RollbackConfigCipher,
		RollbackCopyService,
		RollbackImageService,
		RollbackRemovalService,
		RollbackService,
	],
	exports: [
		DeploymentLogService,
		DeploymentQueueService,
		DeploymentRecordService,
		DeploymentRetentionService,
		DeploymentRunService,
		DeploymentRunnerService,
		DeploymentService,
		RollbackCopyService,
		RollbackRemovalService,
		RollbackService,
	],
})
export class DeploymentModule {}
