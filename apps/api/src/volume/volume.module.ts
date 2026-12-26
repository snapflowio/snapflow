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
import { IdempotencyModule } from '../idempotency/idempotency.module';
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { MachineJobModule } from '../machine-job/machine-job.module';
import { ObjectStorageModule } from '../object-storage/object-storage.module';
import { OrganizationModule } from '../organization/organization.module';
import { PlacementModule } from '../placement/placement.module';
import { VolumeController } from './controllers/volume.controller';
import { VolumeProvisioningController } from './controllers/volume-provisioning.controller';
import { StaleVolumeCopy } from './entities/stale-volume-copy.entity';
import { Volume } from './entities/volume.entity';
import { VolumeBackup } from './entities/volume-backup.entity';
import { LostVolumeJobManager } from './managers/lost-volume-job.manager';
import { StaleVolumeCopyManager } from './managers/stale-volume-copy.manager';
import { VolumeManager } from './managers/volume.manager';
import { VolumeBackupAlertManager } from './managers/volume-backup-alert.manager';
import { VolumeBackupRetentionManager } from './managers/volume-backup-retention.manager';
import { VolumeLastUsedListener } from './managers/volume-last-used.listener';
import { VolumeRetirementBackupManager } from './managers/volume-retirement-backup.manager';
import { VolumeService } from './services/volume.service';
import { VolumeAccessService } from './services/volume-access.service';
import { VolumeAttachmentService } from './services/volume-attachment.service';
import { VolumeBackupService } from './services/volume-backup.service';
import { VolumeBackupObjectService } from './services/volume-backup-object.service';
import { VolumeCheckpointService } from './services/volume-checkpoint.service';
import { VolumeJobProjector } from './services/volume-job.projector';
import { VolumeOperationService } from './services/volume-operation.service';
import { VolumeProvisioningService } from './services/volume-provisioning.service';
import { VolumeResizeService } from './services/volume-resize.service';
import { VolumeRestorePlacementService } from './services/volume-restore-placement.service';
import { VolumeBackupCredentialModule } from './volume-backup-credential.module';

@Module({
	imports: [
		MikroOrmModule.forFeature([StaleVolumeCopy, Volume, VolumeBackup]),
		BillingModule,
		EncryptionModule,
		IdempotencyModule,
		MachineJobModule,
		ObjectStorageModule,
		OrganizationModule,
		PlacementModule,
		RedisConnectionModule,
		VolumeBackupCredentialModule,
	],
	controllers: [VolumeController, VolumeProvisioningController],
	providers: [
		VolumeCheckpointService,
		LostVolumeJobManager,
		VolumeAccessService,
		VolumeAttachmentService,
		VolumeBackupAlertManager,
		VolumeBackupRetentionManager,
		VolumeBackupObjectService,
		VolumeBackupService,
		VolumeJobProjector,
		VolumeLastUsedListener,
		VolumeManager,
		VolumeOperationService,
		VolumeProvisioningService,
		VolumeResizeService,
		VolumeRestorePlacementService,
		StaleVolumeCopyManager,
		VolumeRetirementBackupManager,
		VolumeService,
	],
	exports: [
		VolumeCheckpointService,
		LostVolumeJobManager,
		VolumeAccessService,
		VolumeAttachmentService,
		VolumeBackupAlertManager,
		VolumeBackupRetentionManager,
		VolumeBackupService,
		VolumeManager,
		VolumeProvisioningService,
		VolumeResizeService,
		StaleVolumeCopyManager,
		VolumeRetirementBackupManager,
		VolumeService,
	],
})
export class VolumeModule {}
