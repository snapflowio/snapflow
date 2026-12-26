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
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { MachineJobModule } from '../machine-job/machine-job.module';
import { ObjectStorageModule } from '../object-storage/object-storage.module';
import { RegistryModule } from '../registry/registry.module';
import { WorkloadModule } from '../workload/workload.module';
import { Build } from './entities/build.entity';
import { BuildInfo } from './entities/build-info.entity';
import { BuildDataRetentionManager } from './managers/build-data-retention.manager';
import { BuildMaintenanceManager } from './managers/build-maintenance.manager';
import { BuildService } from './services/build.service';
import { BuildReservationService } from './services/build-reservation.service';
import { BuildReuseService } from './services/build-reuse.service';
import { FilesImageService } from './services/files-image.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([Build, BuildInfo]),
		EncryptionModule,
		MachineJobModule,
		ObjectStorageModule,
		RedisConnectionModule,
		RegistryModule,
		WorkloadModule,
	],
	providers: [
		BuildDataRetentionManager,
		BuildMaintenanceManager,
		BuildReservationService,
		BuildReuseService,
		BuildService,
		FilesImageService,
	],
	exports: [
		BuildDataRetentionManager,
		BuildMaintenanceManager,
		BuildReservationService,
		BuildService,
		FilesImageService,
	],
})
export class BuildModule {}
