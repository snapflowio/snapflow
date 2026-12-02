/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { MachineModule } from '../../machine/machine.module';
import { MachineJobModule } from '../../machine-job/machine-job.module';
import { OrganizationModule } from '../../organization/organization.module';
import { PlacementModule } from '../../placement/placement.module';
import { SettingsModule } from '../../settings/settings.module';
import { DefaultSnapshotBootstrapService } from '../../snapshot/services/default-snapshot-bootstrap.service';
import { SnapshotModule } from '../../snapshot/snapshot.module';
import { UserModule } from '../../user/user.module';
import { VolumeModule } from '../../volume/volume.module';
import { SandboxModule } from '../sandbox.module';
import { BackupJob } from './jobs/backup/backup.job';
import { BackupMaintenanceJob } from './jobs/backup/backup-maintenance.job';
import { DrainingMachineJob } from './jobs/draining-machine.job';
import { SandboxActivityJob } from './jobs/sandbox-activity.job';
import { SandboxCleanupJob } from './jobs/sandbox-cleanup.job';
import { SandboxFundingPolicyJob } from './jobs/sandbox-funding-policy.job';
import { SandboxIdlePolicyJob } from './jobs/sandbox-idle-policy.job';
import { SandboxPriceChangeJob } from './jobs/sandbox-price-change.job';
import { SandboxStartWaitJob } from './jobs/sandbox-start-wait.job';
import { SandboxSyncSchedulerJob } from './jobs/sandbox-sync-scheduler.job';
import { UnobservedCreateReassignmentJob } from './jobs/unobserved-create-reassignment.job';
import { VolumeBackupScheduleJob } from './jobs/volume-backup-schedule.job';

@Module({
	imports: [
		MachineModule,
		MachineJobModule,
		PlacementModule,
		SnapshotModule,
		VolumeModule,
		SandboxModule,
		OrganizationModule,
		SettingsModule,
		UserModule,
	],
	providers: [
		BackupMaintenanceJob,
		BackupJob,
		DrainingMachineJob,
		SandboxCleanupJob,
		SandboxIdlePolicyJob,
		SandboxPriceChangeJob,
		SandboxStartWaitJob,
		SandboxSyncSchedulerJob,
		VolumeBackupScheduleJob,
		SandboxActivityJob,
		SandboxFundingPolicyJob,
		UnobservedCreateReassignmentJob,
		DefaultSnapshotBootstrapService,
	],
	exports: [DefaultSnapshotBootstrapService],
})
export class SandboxSchedulerModule {}
