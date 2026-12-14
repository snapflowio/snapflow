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
import { DockerRegistryModule } from '../docker-registry/docker-registry.module';
import { IdempotencyModule } from '../idempotency/idempotency.module';
import { ControlWakeModule } from '../infra/control-wake/control-wake.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { MachineModule } from '../machine/machine.module';
import { MachineJobModule } from '../machine-job/machine-job.module';
import { RealtimeOutboxDeduplication } from '../notification/entities/realtime-outbox-deduplication.entity';
import { RealtimeOutboxEvent } from '../notification/entities/realtime-outbox-event.entity';
import { OrganizationModule } from '../organization/organization.module';
import { PlacementModule } from '../placement/placement.module';
import { SecretsModule } from '../secrets/secrets.module';
import { SettingsModule } from '../settings/settings.module';
import { SettlementSignerModule } from '../settlement/settlement-signer.module';
import { SnapshotModule } from '../snapshot/snapshot.module';
import { VolumeModule } from '../volume/volume.module';
import { AdminSandboxController } from './controllers/admin-sandbox.controller';
import { MachineSandboxControlController } from './controllers/machine-sandbox-control.controller';
import { MachineSelfController } from './controllers/machine-self.controller';
import { MachineSnapshotControlController } from './controllers/machine-snapshot-control.controller';
import { SandboxController } from './controllers/sandbox.controller';
import { SandboxAutoLifecycleController } from './controllers/sandbox-auto-lifecycle.controller';
import { SandboxCaptureController } from './controllers/sandbox-capture.controller';
import { SandboxCreationController } from './controllers/sandbox-creation.controller';
import { SandboxForkController } from './controllers/sandbox-fork.controller';
import { SandboxLifecycleController } from './controllers/sandbox-lifecycle.controller';
import { SandboxPlacementController } from './controllers/sandbox-placement.controller';
import { SandboxRuntimeController } from './controllers/sandbox-runtime.controller';
import { SandboxSettingsController } from './controllers/sandbox-settings.controller';
import { Sandbox } from './entities/sandbox.entity';
import { SandboxFork } from './entities/sandbox-fork.entity';
import { SandboxLastActivity } from './entities/sandbox-last-activity.entity';
import { SandboxObservedStatus } from './entities/sandbox-observed-status.entity';
import { SandboxPlacement } from './entities/sandbox-placement.entity';
import { SshAccess } from './entities/ssh-access.entity';
import { SandboxArchiveAction } from './managers/actions/sandbox-archive.action';
import { SandboxBuildAction } from './managers/actions/sandbox-build.action';
import { SandboxDestroyAction } from './managers/actions/sandbox-destroy.action';
import { SandboxRestoreAction } from './managers/actions/sandbox-restore.action';
import { SandboxStartAction } from './managers/actions/sandbox-start.action';
import { SandboxStopAction } from './managers/actions/sandbox-stop.action';
import { BackupManager } from './managers/backup/backup.manager';
import { BackupMaintenanceManager } from './managers/backup/backup-maintenance.manager';
import { VolumeBackupScheduleManager } from './managers/backup/volume-backup-schedule.manager';
import { DrainingMachineManager } from './managers/draining-machine/draining-machine.manager';
import { SandboxManager } from './managers/sandbox.manager';
import { SandboxBuildWakeListener } from './managers/sandbox-build-wake.listener';
import { SandboxCleanupManager } from './managers/sandbox-cleanup.manager';
import { SandboxForkSourceListener } from './managers/sandbox-fork-source.listener';
import { SandboxIdlePolicyManager } from './managers/sandbox-idle-policy.manager';
import { SandboxLifecycleCascadeListener } from './managers/sandbox-lifecycle-cascade.listener';
import { SandboxPlacementWakeListener } from './managers/sandbox-placement-wake.listener';
import { SandboxPriceChangeManager } from './managers/sandbox-price-change.manager';
import { SandboxStartWaitManager } from './managers/sandbox-start-wait.manager';
import { SandboxStateWakeListener } from './managers/sandbox-state-wake.listener';
import { SandboxSyncScheduler } from './managers/sandbox-sync-scheduler.manager';
import { SandboxRepository } from './repositories/sandbox.repository';
import { SandboxAdmissionService } from './services/admission/sandbox-admission.service';
import { SandboxApiKeyBudgetService } from './services/admission/sandbox-api-key-budget.service';
import { SandboxQuoteService } from './services/admission/sandbox-quote.service';
import { UnobservedCreateReassignmentService } from './services/admission/unobserved-create-reassignment.service';
import { SandboxArtifactJobProjector } from './services/backup/sandbox-artifact-job.projector';
import { SandboxBackupExecutionService } from './services/backup/sandbox-backup-execution.service';
import { SandboxBackupRequestService } from './services/backup/sandbox-backup-request.service';
import { SandboxBackupStateService } from './services/backup/sandbox-backup-state.service';
import { DrainingMachineEvictionService } from './services/draining-machine/draining-machine-eviction.service';
import { DrainingMachineRecoveryService } from './services/draining-machine/draining-machine-recovery.service';
import { SandboxBuildCreateService } from './services/lifecycle/sandbox-build-create.service';
import { SandboxCaptureService } from './services/lifecycle/sandbox-capture.service';
import { SandboxCreateNotifier } from './services/lifecycle/sandbox-create-notifier.service';
import { SandboxForkService } from './services/lifecycle/sandbox-fork.service';
import { SandboxLifecycleService } from './services/lifecycle/sandbox-lifecycle.service';
import { SandboxRecoveryService } from './services/lifecycle/sandbox-recovery.service';
import { SandboxRespecService } from './services/lifecycle/sandbox-respec.service';
import { SandboxSnapshotCreateService } from './services/lifecycle/sandbox-snapshot-create.service';
import { SandboxStartWaitService } from './services/lifecycle/sandbox-start-wait.service';
import { SandboxService } from './services/sandbox/sandbox.service';
import { SandboxActivityService } from './services/sandbox/sandbox-activity.service';
import { SandboxFundingPolicyService } from './services/sandbox/sandbox-funding-policy.service';
import { SandboxNetworkControlService } from './services/sandbox/sandbox-network-control.service';
import { SandboxQuotaService } from './services/sandbox/sandbox-quota.service';
import { SandboxRuntimeOperationService } from './services/sandbox/sandbox-runtime-operation.service';
import { SandboxRuntimeSpecService } from './services/sandbox/sandbox-runtime-spec.service';
import { SandboxSearchService } from './services/sandbox/sandbox-search.service';
import { SandboxSettingsService } from './services/sandbox/sandbox-settings.service';
import { SandboxObservedStatusProjector } from './services/state/sandbox-observed-status.projector';
import { SandboxObservedStatusService } from './services/state/sandbox-observed-status.service';
import { SandboxStateWaitService } from './services/state/sandbox-state-wait.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([
			RealtimeOutboxDeduplication,
			RealtimeOutboxEvent,
			Sandbox,
			SandboxFork,
			SandboxLastActivity,
			SandboxObservedStatus,
			SandboxPlacement,
			SshAccess,
		]),
		AuthModule,
		BillingModule,
		ControlWakeModule,
		DockerRegistryModule,
		IdempotencyModule,
		MachineJobModule,
		OrganizationModule,
		PlacementModule,
		RedisConnectionModule,
		MachineModule,
		SecretsModule,
		SettingsModule,
		SettlementSignerModule,
		SnapshotModule,
		VolumeModule,
	],
	controllers: [
		SandboxController,
		SandboxCreationController,
		SandboxPlacementController,
		SandboxLifecycleController,
		SandboxRuntimeController,
		SandboxSettingsController,
		SandboxAutoLifecycleController,
		SandboxCaptureController,
		SandboxForkController,
		MachineSelfController,
		MachineSandboxControlController,
		MachineSnapshotControlController,
		AdminSandboxController,
	],
	providers: [
		BackupMaintenanceManager,
		BackupManager,
		DrainingMachineEvictionService,
		DrainingMachineManager,
		DrainingMachineRecoveryService,
		SandboxActivityService,
		SandboxAdmissionService,
		SandboxArchiveAction,
		SandboxArtifactJobProjector,
		SandboxBackupExecutionService,
		SandboxBackupRequestService,
		SandboxBackupStateService,
		SandboxBuildAction,
		SandboxBuildCreateService,
		SandboxBuildWakeListener,
		SandboxPlacementWakeListener,
		SandboxCaptureService,
		SandboxCleanupManager,
		SandboxCreateNotifier,
		SandboxDestroyAction,
		SandboxForkService,
		SandboxForkSourceListener,
		SandboxFundingPolicyService,
		SandboxIdlePolicyManager,
		SandboxPriceChangeManager,
		SandboxLifecycleCascadeListener,
		SandboxLifecycleService,
		SandboxManager,
		SandboxNetworkControlService,
		SandboxObservedStatusProjector,
		SandboxObservedStatusService,
		SandboxQuotaService,
		SandboxQuoteService,
		SandboxApiKeyBudgetService,
		SandboxRecoveryService,
		SandboxRepository,
		SandboxRespecService,
		SandboxRestoreAction,
		SandboxRuntimeOperationService,
		SandboxRuntimeSpecService,
		SandboxSearchService,
		SandboxService,
		SandboxSettingsService,
		SandboxSnapshotCreateService,
		SandboxStartAction,
		SandboxStartWaitManager,
		SandboxStartWaitService,
		SandboxStateWaitService,
		SandboxStateWakeListener,
		SandboxStopAction,
		SandboxSyncScheduler,
		UnobservedCreateReassignmentService,
		VolumeBackupScheduleManager,
	],
	exports: [
		BackupMaintenanceManager,
		BackupManager,
		DrainingMachineManager,
		SandboxActivityService,
		SandboxApiKeyBudgetService,
		SandboxCleanupManager,
		SandboxFundingPolicyService,
		SandboxIdlePolicyManager,
		SandboxPriceChangeManager,
		SandboxLifecycleService,
		SandboxNetworkControlService,
		SandboxQuoteService,
		SandboxRespecService,
		SandboxService,
		SandboxSnapshotCreateService,
		SandboxStartWaitManager,
		SandboxSyncScheduler,
		UnobservedCreateReassignmentService,
		VolumeBackupScheduleManager,
	],
})
export class SandboxModule {}
