/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { ObjectStorageModule } from '../object-storage/object-storage.module';
import { VolumeBackupCredentialService } from './services/volume-backup-credential.service';
import { VolumeBackupDataKeyService } from './services/volume-backup-data-key.service';

@Module({
	imports: [EncryptionModule, ObjectStorageModule],
	providers: [VolumeBackupCredentialService, VolumeBackupDataKeyService],
	exports: [VolumeBackupCredentialService, VolumeBackupDataKeyService],
})
export class VolumeBackupCredentialModule {}
