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
import { BillingModule } from '../billing/billing.module';
import { DeploymentModule } from '../deployment/deployment.module';
import { EgressPolicyModule } from '../egress/egress-policy.module';
import { ControlWakeModule } from '../infra/control-wake/control-wake.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { MachineModule } from '../machine/machine.module';
import { MachineJobModule } from '../machine-job/machine-job.module';
import { MarketplaceModule } from '../marketplace/marketplace.module';
import { ObjectStorageModule } from '../object-storage/object-storage.module';
import { OrganizationModule } from '../organization/organization.module';
import { PlacementModule } from '../placement/placement.module';
import { RegistryModule } from '../registry/registry.module';
import { SecretsModule } from '../secrets/secrets.module';
import { SettingsModule } from '../settings/settings.module';
import { SettlementSignerModule } from '../settlement/settlement-signer.module';
import { SnapshotModule } from '../snapshot/snapshot.module';
import { UsageModule } from '../usage/usage.module';
import { VolumeModule } from '../volume/volume.module';
import { MachineGpuController } from './controllers/machine-gpu.controller';
import { MachineImageControlController } from './controllers/machine-image-control.controller';
import { MachineSelfController } from './controllers/machine-self.controller';
import { MachineSelfGpuController } from './controllers/machine-self-gpu.controller';
import { MachineWorkloadControlController } from './controllers/machine-workload-control.controller';
import { Workload } from './entities/workload.entity';
import { WorkloadConnectionRecord } from './entities/workload-connection-record.entity';
import { WorkloadLastActivity } from './entities/workload-last-activity.entity';
import { WorkloadObservedStatus } from './entities/workload-observed-status.entity';
import { WorkloadPlacement } from './entities/workload-placement.entity';
import { WorkloadSecretBinding } from './entities/workload-secret-binding.entity';
import { WorkloadSecretBindingSet } from './entities/workload-secret-binding-set.entity';
import { WorkloadArchiveAction } from './managers/actions/workload-archive.action';
import { WorkloadBuildAction } from './managers/actions/workload-build.action';
import { WorkloadDestroyAction } from './managers/actions/workload-destroy.action';
import { WorkloadRestoreAction } from './managers/actions/workload-restore.action';
import { WorkloadStartAction } from './managers/actions/workload-start.action';
import { WorkloadStopAction } from './managers/actions/workload-stop.action';
import { BackupManager } from './managers/backup/backup.manager';
import { BackupMaintenanceManager } from './managers/backup/backup-maintenance.manager';
import { VolumeBackupScheduleManager } from './managers/backup/volume-backup-schedule.manager';
import { DrainingMachineManager } from './managers/draining-machine/draining-machine.manager';
import { WorkloadManager } from './managers/workload.manager';
import { WorkloadBuildWakeListener } from './managers/workload-build-wake.listener';
import { WorkloadIdlePolicyManager } from './managers/workload-idle-policy.manager';
import { WorkloadPlacementWakeListener } from './managers/workload-placement-wake.listener';
import { WorkloadPriceChangeManager } from './managers/workload-price-change.manager';
import { WorkloadStartWaitManager } from './managers/workload-start-wait.manager';
import { WorkloadStateWakeListener } from './managers/workload-state-wake.listener';
import { WorkloadSyncScheduler } from './managers/workload-sync-scheduler.manager';
import { WorkloadRepository } from './repositories/workload.repository';
import { UnobservedCreateReassignmentService } from './services/admission/unobserved-create-reassignment.service';
import { WorkloadAdmissionService } from './services/admission/workload-admission.service';
import { WorkloadApiKeyBudgetService } from './services/admission/workload-api-key-budget.service';
import { WorkloadQuoteService } from './services/admission/workload-quote.service';
import { WorkloadArtifactJobProjector } from './services/backup/workload-artifact-job.projector';
import { WorkloadBackupExecutionService } from './services/backup/workload-backup-execution.service';
import { WorkloadBackupRequestService } from './services/backup/workload-backup-request.service';
import { WorkloadBackupStateService } from './services/backup/workload-backup-state.service';
import { WorkloadCaptureWatchdogService } from './services/backup/workload-capture-watchdog.service';
import { DrainingMachineEvictionService } from './services/draining-machine/draining-machine-eviction.service';
import { DrainingMachineRecoveryService } from './services/draining-machine/draining-machine-recovery.service';
import { LostMachineEvictionService } from './services/draining-machine/lost-machine-eviction.service';
import { WorkloadArchiveService } from './services/lifecycle/workload-archive.service';
import { WorkloadCreateNotifier } from './services/lifecycle/workload-create-notifier.service';
import { WorkloadImageCreateService } from './services/lifecycle/workload-image-create.service';
import { WorkloadLifecycleService } from './services/lifecycle/workload-lifecycle.service';
import { WorkloadRecoveryService } from './services/lifecycle/workload-recovery.service';
import { WorkloadStartWaitService } from './services/lifecycle/workload-start-wait.service';
import { InterruptiblePreemptionService } from './services/reservation/interruptible-preemption.service';
import { MachineGpuControlService } from './services/reservation/machine-gpu-control.service';
import { MachineReservationService } from './services/reservation/machine-reservation.service';
import { UnfundedDiskReleaseService } from './services/runtime/unfunded-disk-release.service';
import { UnfundedStorageTrimService } from './services/runtime/unfunded-storage-trim.service';
import { WorkloadActivityService } from './services/runtime/workload-activity.service';
import { WorkloadCommandService } from './services/runtime/workload-command.service';
import { WorkloadContainerService } from './services/runtime/workload-container.service';
import { WorkloadFundingPolicyService } from './services/runtime/workload-funding-policy.service';
import { WorkloadNetworkControlService } from './services/runtime/workload-network-control.service';
import { WorkloadQuotaService } from './services/runtime/workload-quota.service';
import { WorkloadRuntimeOperationService } from './services/runtime/workload-runtime-operation.service';
import { WorkloadRuntimeSpecService } from './services/runtime/workload-runtime-spec.service';
import { WorkloadObservedStatusProjector } from './services/state/workload-observed-status.projector';
import { WorkloadObservedStatusService } from './services/state/workload-observed-status.service';

const EXPORTED_PROVIDERS = [
	MachineGpuControlService,
	BackupMaintenanceManager,
	BackupManager,
	DrainingMachineManager,
	MachineReservationService,
	UnobservedCreateReassignmentService,
	VolumeBackupScheduleManager,
	WorkloadActivityService,
	WorkloadArchiveService,
	WorkloadAdmissionService,
	WorkloadApiKeyBudgetService,
	WorkloadBackupRequestService,
	WorkloadCommandService,
	WorkloadContainerService,
	WorkloadCreateNotifier,
	WorkloadFundingPolicyService,
	WorkloadIdlePolicyManager,
	WorkloadImageCreateService,
	WorkloadLifecycleService,
	WorkloadNetworkControlService,
	WorkloadPriceChangeManager,
	WorkloadQuotaService,
	WorkloadQuoteService,
	WorkloadRecoveryService,
	WorkloadRepository,
	WorkloadRuntimeOperationService,
	WorkloadRuntimeSpecService,
	WorkloadStartWaitManager,
	WorkloadStartWaitService,
	WorkloadSyncScheduler,
];

@Module({
	imports: [
		MikroOrmModule.forFeature([
			Workload,
			WorkloadConnectionRecord,
			WorkloadLastActivity,
			WorkloadObservedStatus,
			WorkloadPlacement,
			WorkloadSecretBinding,
			WorkloadSecretBindingSet,
		]),
		BillingModule,
		ControlWakeModule,
		DeploymentModule,
		EgressPolicyModule,
		RegistryModule,
		MachineJobModule,
		MachineModule,
		MarketplaceModule,
		ObjectStorageModule,
		OrganizationModule,
		PlacementModule,
		RedisConnectionModule,
		SecretsModule,
		SettingsModule,
		SettlementSignerModule,
		SnapshotModule,
		UsageModule,
		VolumeModule,
	],
	controllers: [
		MachineGpuController,
		MachineWorkloadControlController,
		MachineSelfController,
		MachineSelfGpuController,
		MachineImageControlController,
	],
	providers: [
		...EXPORTED_PROVIDERS,
		UnfundedDiskReleaseService,
		UnfundedStorageTrimService,
		DrainingMachineEvictionService,
		LostMachineEvictionService,
		DrainingMachineRecoveryService,
		InterruptiblePreemptionService,
		WorkloadArchiveAction,
		WorkloadArtifactJobProjector,
		WorkloadBackupExecutionService,
		WorkloadBackupStateService,
		WorkloadBuildAction,
		WorkloadBuildWakeListener,
		WorkloadCaptureWatchdogService,
		WorkloadDestroyAction,
		WorkloadManager,
		WorkloadObservedStatusProjector,
		WorkloadObservedStatusService,
		WorkloadPlacementWakeListener,
		WorkloadRestoreAction,
		WorkloadStartAction,
		WorkloadStateWakeListener,
		WorkloadStopAction,
	],
	exports: EXPORTED_PROVIDERS,
})
export class WorkloadModule {}
