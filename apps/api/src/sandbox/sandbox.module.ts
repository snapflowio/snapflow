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
import { BillingModule } from '../billing/billing.module';
import { EnvironmentModule } from '../environment/environment.module';
import { IdempotencyModule } from '../idempotency/idempotency.module';
import { ControlWakeModule } from '../infra/control-wake/control-wake.module';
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
import { SnapshotModule } from '../snapshot/snapshot.module';
import { UsageModule } from '../usage/usage.module';
import { VolumeModule } from '../volume/volume.module';
import { WorkloadModule } from '../workload/workload.module';
import { AdminSandboxController } from './controllers/admin-sandbox.controller';
import { ExposureController } from './controllers/exposure.controller';
import { ExposureAccessGrantController } from './controllers/exposure-access-grant.controller';
import { SandboxController } from './controllers/sandbox.controller';
import { SandboxAutoLifecycleController } from './controllers/sandbox-auto-lifecycle.controller';
import { SandboxCaptureController } from './controllers/sandbox-capture.controller';
import { SandboxCreationController } from './controllers/sandbox-creation.controller';
import { SandboxEnvironmentController } from './controllers/sandbox-environment.controller';
import { SandboxForkController } from './controllers/sandbox-fork.controller';
import { SandboxLifecycleController } from './controllers/sandbox-lifecycle.controller';
import { SandboxPlacementController } from './controllers/sandbox-placement.controller';
import { SandboxRuntimeController } from './controllers/sandbox-runtime.controller';
import { SandboxSettingsController } from './controllers/sandbox-settings.controller';
import { SandboxTelemetryController } from './controllers/sandbox-telemetry.controller';
import { SshAccessController } from './controllers/ssh-access.controller';
import { SshRelayController } from './controllers/ssh-relay.controller';
import { SystemExposureController } from './controllers/system-exposure.controller';
import { Sandbox } from './entities/sandbox.entity';
import { SandboxFork } from './entities/sandbox-fork.entity';
import { SshAccess } from './entities/ssh-access.entity';
import { SandboxCleanupManager } from './managers/sandbox-cleanup.manager';
import { SandboxForkSourceListener } from './managers/sandbox-fork-source.listener';
import { SandboxIdlePolicyManager } from './managers/sandbox-idle-policy.manager';
import { SandboxPersistenceListener } from './managers/sandbox-persistence.listener';
import { SandboxAdmissionService } from './services/admission/sandbox-admission.service';
import { SandboxVariableService } from './services/admission/sandbox-variable.service';
import { SandboxService } from './services/core/sandbox.service';
import { SandboxEnvironmentService } from './services/core/sandbox-environment.service';
import { SandboxSearchService } from './services/core/sandbox-search.service';
import { SandboxSettingsService } from './services/core/sandbox-settings.service';
import { SandboxStateWaitService } from './services/core/sandbox-state-wait.service';
import { SandboxCaptureService } from './services/lifecycle/sandbox-capture.service';
import { SandboxCreateService } from './services/lifecycle/sandbox-create.service';
import { SandboxForkService } from './services/lifecycle/sandbox-fork.service';
import { SandboxLifecycleService } from './services/lifecycle/sandbox-lifecycle.service';
import { SshAccessService } from './services/ssh/ssh-access.service';
import { SshRelayService } from './services/ssh/ssh-relay.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([Sandbox, SandboxFork, SshAccess]),
		AuthModule,
		BillingModule,
		ControlWakeModule,
		EnvironmentModule,
		RegistryModule,
		IdempotencyModule,
		LogModule,
		MachineJobModule,
		MachineModule,
		MetricModule,
		NetworkingModule,
		OrganizationModule,
		PlacementModule,
		SecretsModule,
		SnapshotModule,
		UsageModule,
		VolumeModule,
		WorkloadModule,
		LocationModule,
	],
	controllers: [
		SandboxController,
		SandboxCreationController,
		SandboxEnvironmentController,
		SandboxPlacementController,
		SandboxLifecycleController,
		SandboxTelemetryController,
		SandboxRuntimeController,
		SandboxSettingsController,
		SandboxAutoLifecycleController,
		SandboxCaptureController,
		SandboxForkController,
		AdminSandboxController,
		ExposureController,
		SystemExposureController,
		ExposureAccessGrantController,
		SshAccessController,
		SshRelayController,
	],
	providers: [
		SandboxAdmissionService,
		SandboxCaptureService,
		SandboxCleanupManager,
		SandboxCreateService,
		SandboxEnvironmentService,
		SandboxForkService,
		SandboxForkSourceListener,
		SandboxIdlePolicyManager,
		SandboxLifecycleService,
		SandboxPersistenceListener,
		SandboxSearchService,
		SandboxService,
		SandboxSettingsService,
		SandboxStateWaitService,
		SandboxVariableService,
		SshAccessService,
		SshRelayService,
	],
	exports: [
		SandboxCleanupManager,
		SandboxIdlePolicyManager,
		SandboxLifecycleService,
		SandboxService,
	],
})
export class SandboxModule {}
