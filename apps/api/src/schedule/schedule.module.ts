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
import { DeploymentModule } from '../deployment/deployment.module';
import { LocationModule } from '../location/location.module';
import { OrganizationModule } from '../organization/organization.module';
import { ServiceModule } from '../service/service.module';
import { WorkloadModule } from '../workload/workload.module';
import { ScheduleController } from './controllers/schedule.controller';
import { Schedule } from './entities/schedule.entity';
import { ScheduleRunFinishedListener } from './managers/schedule-run-finished.listener';
import { ScheduleServiceDeletingListener } from './managers/schedule-service-deleting.listener';
import { ScheduleService } from './services/schedule.service';
import { ScheduleNotifier } from './services/schedule-notifier.service';
import { ScheduleRunService } from './services/schedule-run.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([Schedule]),
		DeploymentModule,
		LocationModule,
		OrganizationModule,
		ServiceModule,
		WorkloadModule,
	],
	controllers: [ScheduleController],
	providers: [
		ScheduleNotifier,
		ScheduleRunFinishedListener,
		ScheduleRunService,
		ScheduleService,
		ScheduleServiceDeletingListener,
	],
	exports: [ScheduleRunService],
})
export class ScheduleModule {}
