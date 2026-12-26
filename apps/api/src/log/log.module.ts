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
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { MachineModule } from '../machine/machine.module';
import { ObjectStorageModule } from '../object-storage/object-storage.module';
import { MachineLogController } from './controllers/machine-log.controller';
import { LogChunk } from './entities/log-chunk.entity';
import { LogReservation } from './entities/log-reservation.entity';
import { LogVolume } from './entities/log-volume.entity';
import { LogBudgetService } from './services/log-budget.service';
import { LogDeletionService } from './services/log-deletion.service';
import { LogObjectStoreService } from './services/log-object-store.service';
import { LogReaderService } from './services/log-reader.service';
import { LogWriterService } from './services/log-writer.service';
import { MachineLogIngestService } from './services/machine-log-ingest.service';
import { MachineLogSourceService } from './services/machine-log-source.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([LogChunk, LogReservation, LogVolume]),
		MachineModule,
		ObjectStorageModule,
		RedisConnectionModule,
	],
	controllers: [MachineLogController],
	providers: [
		LogBudgetService,
		LogDeletionService,
		LogObjectStoreService,
		LogReaderService,
		LogWriterService,
		MachineLogIngestService,
		MachineLogSourceService,
	],
	exports: [LogDeletionService, LogReaderService, LogWriterService],
})
export class LogModule {}
