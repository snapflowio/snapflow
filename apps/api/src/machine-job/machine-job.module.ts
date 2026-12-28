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
import { DestinationModule } from '../destination/destination.module';
import { ControlWakeModule } from '../infra/control-wake/control-wake.module';
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { MachineModule } from '../machine/machine.module';
import { ObjectStorageModule } from '../object-storage/object-storage.module';
import { RegistryModule } from '../registry/registry.module';
import { VolumeBackupCredentialModule } from '../volume/volume-backup-credential.module';
import { JobController } from './controllers/job.controller';
import { MachineDiskCleanupController } from './controllers/machine-disk-cleanup.controller';
import { Job } from './entities/job.entity';
import { JobLeaseExpiryManager } from './managers/job-lease-expiry.manager';
import { JobBuildCredentialService } from './services/credentials/job-build-credential.service';
import { JobCredentialService } from './services/credentials/job-credential.service';
import { JobRegistryCredentialService } from './services/credentials/job-registry-credential.service';
import { JobSnapshotCredentialService } from './services/credentials/job-snapshot-credential.service';
import { JobVolumeCredentialService } from './services/credentials/job-volume-credential.service';
import { JobService } from './services/job.service';
import { JobBuildCipher } from './services/job-build-cipher.service';
import { JobCommandCipher } from './services/job-command-cipher.service';
import { JobCompletionService } from './services/job-completion.service';
import { JobLeaseService } from './services/job-lease.service';
import { JobObjectService } from './services/job-object.service';
import { JobObjectStoreService } from './services/job-object-store.service';
import { JobPollService } from './services/job-poll.service';
import { JobProjectionService } from './services/job-projection.service';
import { JobSettlementService } from './services/job-settlement.service';
import { JobStateHandlerService } from './services/job-state-handler.service';
import { MachineDiskCleanupService } from './services/machine-disk-cleanup.service';
import { MachineJobDispatchService } from './services/machine-job-dispatch.service';

@Module({
	imports: [
		RegistryModule,
		MikroOrmModule.forFeature([Job]),
		ControlWakeModule,
		DestinationModule,
		DiscoveryModule,
		EncryptionModule,
		ObjectStorageModule,
		MachineModule,
		VolumeBackupCredentialModule,
	],
	controllers: [JobController, MachineDiskCleanupController],
	providers: [
		JobBuildCipher,
		JobCommandCipher,
		JobBuildCredentialService,
		JobCompletionService,
		JobCredentialService,
		JobLeaseExpiryManager,
		JobLeaseService,
		JobObjectService,
		JobObjectStoreService,
		JobPollService,
		JobProjectionService,
		JobRegistryCredentialService,
		JobService,
		JobSettlementService,
		JobSnapshotCredentialService,
		JobStateHandlerService,
		JobVolumeCredentialService,
		MachineDiskCleanupService,
		MachineJobDispatchService,
	],
	exports: [
		JobBuildCipher,
		JobCommandCipher,
		JobLeaseExpiryManager,
		JobObjectStoreService,
		JobProjectionService,
		JobService,
		JobSettlementService,
		MachineJobDispatchService,
	],
})
export class MachineJobModule {}
