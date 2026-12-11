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
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { IdempotencyModule } from '../idempotency/idempotency.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { NetworkingModule } from '../networking/networking.module';
import { OrganizationModule } from '../organization/organization.module';
import { SandboxModule } from '../sandbox/sandbox.module';
import { SecretsModule } from '../secrets/secrets.module';
import { SettingsModule } from '../settings/settings.module';
import { VolumeModule } from '../volume/volume.module';
import { TemplateController } from './controllers/template.controller';
import { TemplateDeployController } from './controllers/template-deploy.controller';
import { TemplateDeploymentController } from './controllers/template-deployment.controller';
import { TemplateDeployment } from './entities/template-deployment.entity';
import { TemplateDeploymentEnvVariable } from './entities/template-deployment-env-variable.entity';
import { TemplateDeploymentSecret } from './entities/template-deployment-secret.entity';
import { TemplateDeploymentVolume } from './entities/template-deployment-volume.entity';
import { TemplateLicenceAcceptance } from './entities/template-licence-acceptance.entity';
import { TemplateVersion } from './entities/template-version.entity';
import { TemplateSandboxEventListener } from './managers/template-sandbox-event.listener';
import { TemplateCatalogService } from './services/template-catalog.service';
import { TemplateDeletionRunnerService } from './services/template-deletion-runner.service';
import { TemplateDeployService } from './services/template-deploy.service';
import { TemplateDeployVersionService } from './services/template-deploy-version.service';
import { TemplateDeploymentContextService } from './services/template-deployment-context.service';
import { TemplateDeploymentOperationService } from './services/template-deployment-operation.service';
import { TemplateDeploymentProvisioningService } from './services/template-deployment-provisioning.service';
import { TemplateDeploymentReconcilerService } from './services/template-deployment-reconciler.service';
import { TemplateDeploymentViewService } from './services/template-deployment-view.service';
import { TemplateEnvVariableService } from './services/template-env-variable.service';
import { TemplateExposureProvisioningService } from './services/template-exposure-provisioning.service';
import { TemplateExternalProbeService } from './services/template-external-probe.service';
import { TemplateLicenceService } from './services/template-licence.service';
import { TemplateOperationRunnerService } from './services/template-operation-runner.service';
import { TemplatePublicPortService } from './services/template-public-port.service';
import { TemplateQuoteService } from './services/template-quote.service';
import { TemplateRespecRequestService } from './services/template-respec-request.service';
import { TemplateSandboxControlService } from './services/template-sandbox-control.service';
import { TemplateVersionService } from './services/template-version.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([
			TemplateVersion,
			TemplateDeployment,
			TemplateDeploymentVolume,
			TemplateDeploymentSecret,
			TemplateDeploymentEnvVariable,
			TemplateLicenceAcceptance,
		]),
		AuditModule,
		AuthModule,
		IdempotencyModule,
		NetworkingModule,
		OrganizationModule,
		RedisConnectionModule,
		SandboxModule,
		SecretsModule,
		SettingsModule,
		VolumeModule,
	],
	controllers: [
		TemplateController,
		TemplateDeployController,
		TemplateDeploymentController,
	],
	providers: [
		TemplateCatalogService,
		TemplateDeletionRunnerService,
		TemplateDeployService,
		TemplateDeployVersionService,
		TemplateDeploymentContextService,
		TemplateDeploymentOperationService,
		TemplateDeploymentProvisioningService,
		TemplateDeploymentReconcilerService,
		TemplateDeploymentViewService,
		TemplateEnvVariableService,
		TemplateExposureProvisioningService,
		TemplateExternalProbeService,
		TemplateLicenceService,
		TemplateOperationRunnerService,
		TemplatePublicPortService,
		TemplateQuoteService,
		TemplateRespecRequestService,
		TemplateSandboxControlService,
		TemplateSandboxEventListener,
		TemplateVersionService,
	],
	exports: [
		TemplateCatalogService,
		TemplateDeploymentReconcilerService,
		TemplateVersionService,
	],
})
export class TemplateModule {}
