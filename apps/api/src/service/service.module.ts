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
import { AuthModule } from '../auth/auth.module';
import { DeploymentModule } from '../deployment/deployment.module';
import { EnvironmentModule } from '../environment/environment.module';
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { LocationModule } from '../location/location.module';
import { LogModule } from '../log/log.module';
import { MachineModule } from '../machine/machine.module';
import { MachineJobModule } from '../machine-job/machine-job.module';
import { MetricModule } from '../metric/metric.module';
import { NetworkingModule } from '../networking/networking.module';
import { OrganizationModule } from '../organization/organization.module';
import { PlacementModule } from '../placement/placement.module';
import { RegistryModule } from '../registry/registry.module';
import { SecretsModule } from '../secrets/secrets.module';
import { SettingsModule } from '../settings/settings.module';
import { VolumeModule } from '../volume/volume.module';
import { WorkloadModule } from '../workload/workload.module';
import { EnvironmentServiceController } from './controllers/environment-service.controller';
import { ServiceController } from './controllers/service.controller';
import { ServiceActionController } from './controllers/service-action.controller';
import { ServiceBasicAuthController } from './controllers/service-basic-auth.controller';
import { ServiceContainerController } from './controllers/service-container.controller';
import { ServiceDataVolumeController } from './controllers/service-data-volume.controller';
import { ServiceMaintenanceController } from './controllers/service-maintenance.controller';
import { ServiceMountController } from './controllers/service-mount.controller';
import { ServicePatchController } from './controllers/service-patch.controller';
import { ServicePortController } from './controllers/service-port.controller';
import { ServiceRedirectController } from './controllers/service-redirect.controller';
import { ServiceSessionController } from './controllers/service-session.controller';
import { ServiceTelemetryController } from './controllers/service-telemetry.controller';
import { Service } from './entities/service.entity';
import { ServiceBasicAuth } from './entities/service-basic-auth.entity';
import { ServiceMaintenance } from './entities/service-maintenance.entity';
import { ServiceMount } from './entities/service-mount.entity';
import { ServicePatch } from './entities/service-patch.entity';
import { ServicePort } from './entities/service-port.entity';
import { ServiceReachability } from './entities/service-reachability.entity';
import { ServiceRedirect } from './entities/service-redirect.entity';
import { ServiceRollout } from './entities/service-rollout.entity';
import { ServiceTag } from './entities/service-tag.entity';
import { ServiceDeploymentStatusListener } from './managers/service-deployment-status.listener';
import { ServiceEnvironmentNetworkListener } from './managers/service-environment-network.listener';
import { ServicePortDeletingListener } from './managers/service-port-deleting.listener';
import { ServiceRuntimeStateListener } from './managers/service-runtime-state.listener';
import { ServiceActionService } from './services/actions/service-action.service';
import { ServiceBulkActionService } from './services/actions/service-bulk-action.service';
import { ServiceDeletionService } from './services/actions/service-deletion.service';
import { ServiceBasicAuthService } from './services/configuration/service-basic-auth.service';
import { ServiceConfigurationService } from './services/configuration/service-configuration.service';
import { ServiceEnvResolver } from './services/configuration/service-env-resolver.service';
import { ServiceEnvironmentNetworkService } from './services/configuration/service-environment-network.service';
import { ServiceMaintenanceService } from './services/configuration/service-maintenance.service';
import { ServicePatchService } from './services/configuration/service-patch.service';
import { ServicePortService } from './services/configuration/service-port.service';
import { ServiceRedirectService } from './services/configuration/service-redirect.service';
import { ServiceSecretCipher } from './services/configuration/service-secret-cipher.service';
import { ServiceSettingsService } from './services/configuration/service-settings.service';
import { ServiceTagService } from './services/configuration/service-tag.service';
import { ServiceDataCheckpointService } from './services/data/service-data-checkpoint.service';
import { ServiceDataGrowthService } from './services/data/service-data-growth.service';
import { ServiceDataVolumeService } from './services/data/service-data-volume.service';
import { ServiceImageDownloadService } from './services/data/service-image-download.service';
import { ServiceMountService } from './services/data/service-mount.service';
import { ServiceVolumeService } from './services/data/service-volume.service';
import { LostMachineRelocationService } from './services/relocation/lost-machine-relocation.service';
import { ServiceDuplicationService } from './services/relocation/service-duplication.service';
import { ServicePlacementService } from './services/relocation/service-placement.service';
import { ServiceRelocationPlanner } from './services/relocation/service-relocation-planner.service';
import { ServiceResourceDuplicator } from './services/relocation/service-resource-duplicator.service';
import { ServiceDeploymentService } from './services/rollout/service-deployment.service';
import { ServiceDeploymentCommandService } from './services/rollout/service-deployment-command.service';
import { ServiceRolloutService } from './services/rollout/service-rollout.service';
import { ServiceRolloutExecutor } from './services/rollout/service-rollout-executor.service';
import { ServiceRolloutLaunchService } from './services/rollout/service-rollout-launch.service';
import { ServiceRolloutRecordService } from './services/rollout/service-rollout-record.service';
import { ServiceRolloutRecoveryService } from './services/rollout/service-rollout-recovery.service';
import { ServiceRolloutReplacementService } from './services/rollout/service-rollout-replacement.service';
import { ServiceRolloutUndoService } from './services/rollout/service-rollout-undo.service';
import { ServiceContainerService } from './services/runtime/service-container.service';
import { ServiceEndpointService } from './services/runtime/service-endpoint.service';
import { ServiceReachabilityService } from './services/runtime/service-reachability.service';
import { ServiceReadinessService } from './services/runtime/service-readiness.service';
import { ServiceReplicaService } from './services/runtime/service-replica.service';
import { ServiceRoutingNotifier } from './services/runtime/service-routing-notifier.service';
import { ServiceRuntimeStateService } from './services/runtime/service-runtime-state.service';
import { ServiceSessionService } from './services/runtime/service-session.service';
import { ServiceTelemetryService } from './services/runtime/service-telemetry.service';
import { ServiceWorkloadService } from './services/runtime/service-workload.service';
import { ServiceWorkloadLifecycleService } from './services/runtime/service-workload-lifecycle.service';
import { ServiceService } from './services/service.service';
import { ServiceKindRegistry } from './services/service-kind.registry';
import { ServiceListingService } from './services/service-listing.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([
			Service,
			ServiceMaintenance,
			ServiceMount,
			ServiceReachability,
			ServicePatch,
			ServicePort,
			ServiceRedirect,
			ServiceBasicAuth,
			ServiceRollout,
			ServiceTag,
		]),
		AuthModule,
		DeploymentModule,
		EncryptionModule,
		LogModule,
		MachineModule,
		MachineJobModule,
		MetricModule,
		NetworkingModule,
		OrganizationModule,
		EnvironmentModule,
		PlacementModule,
		RedisConnectionModule,
		RegistryModule,
		SecretsModule,
		SettingsModule,
		VolumeModule,
		WorkloadModule,
		LocationModule,
	],
	controllers: [
		EnvironmentServiceController,
		ServiceActionController,
		ServiceContainerController,
		ServiceController,
		ServiceDataVolumeController,
		ServiceMaintenanceController,
		ServiceMountController,
		ServicePatchController,
		ServicePortController,
		ServiceRedirectController,
		ServiceBasicAuthController,
		ServiceSessionController,
		ServiceTelemetryController,
	],
	providers: [
		LostMachineRelocationService,
		ServiceActionService,
		ServiceBulkActionService,
		ServiceConfigurationService,
		ServiceContainerService,
		ServiceDataCheckpointService,
		ServiceDataGrowthService,
		ServiceDataVolumeService,
		ServiceDeletionService,
		ServiceDeploymentService,
		ServiceDeploymentCommandService,
		ServiceDeploymentStatusListener,
		ServiceDuplicationService,
		ServiceEndpointService,
		ServiceEnvResolver,
		ServiceEnvironmentNetworkListener,
		ServiceEnvironmentNetworkService,
		ServiceKindRegistry,
		ServiceListingService,
		ServiceMaintenanceService,
		ServiceMountService,
		ServicePatchService,
		ServicePortService,
		ServicePortDeletingListener,
		ServiceRedirectService,
		ServiceResourceDuplicator,
		ServiceBasicAuthService,
		ServiceRoutingNotifier,
		ServicePlacementService,
		ServiceImageDownloadService,
		ServiceReachabilityService,
		ServiceReadinessService,
		ServiceRelocationPlanner,
		ServiceReplicaService,
		ServiceRolloutExecutor,
		ServiceRolloutLaunchService,
		ServiceRolloutRecordService,
		ServiceRolloutRecoveryService,
		ServiceRolloutReplacementService,
		ServiceRolloutService,
		ServiceRolloutUndoService,
		ServiceRuntimeStateListener,
		ServiceRuntimeStateService,
		ServiceSecretCipher,
		ServiceService,
		ServiceSettingsService,
		ServiceSessionService,
		ServiceTagService,
		ServiceTelemetryService,
		ServiceVolumeService,
		ServiceWorkloadService,
		ServiceWorkloadLifecycleService,
	],
	exports: [
		LostMachineRelocationService,
		ServiceDataVolumeService,
		ServiceDeploymentCommandService,
		ServiceMaintenanceService,
		ServiceMountService,
		ServicePatchService,
		ServicePortService,
		ServiceRedirectService,
		ServiceBasicAuthService,
		ServiceReachabilityService,
		ServiceReadinessService,
		ServiceReplicaService,
		ServiceWorkloadService,
		ServiceWorkloadLifecycleService,
		ServiceActionService,
		ServiceDeletionService,
		ServiceDeploymentService,
		ServiceDuplicationService,
		ServiceEnvResolver,
		ServiceEnvironmentNetworkService,
		ServiceKindRegistry,
		ServicePlacementService,
		ServiceRolloutRecoveryService,
		ServiceRolloutService,
		ServiceRuntimeStateService,
		ServiceSecretCipher,
		ServiceService,
		ServiceSettingsService,
		ServiceTagService,
		ServiceTelemetryService,
		ServiceVolumeService,
	],
})
export class ServiceModule {}
