/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { VolumeModule } from '../volume.module';
import { VolumeJob } from './jobs/volume.job';
import { VolumeBackupRetentionJob } from './jobs/volume-backup-retention.job';
import { VolumeRetirementBackupJob } from './jobs/volume-retirement-backup.job';

@Module({
	imports: [VolumeModule],
	providers: [VolumeBackupRetentionJob, VolumeJob, VolumeRetirementBackupJob],
})
export class VolumeSchedulerModule {}
