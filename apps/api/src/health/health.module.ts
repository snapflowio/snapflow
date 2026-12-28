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
import { HealthController } from './controllers/health.controller';
import { ControlPlaneLiveness } from './entities/control-plane-liveness.entity';
import { ControlPlaneLivenessService } from './services/control-plane-liveness.service';

@Module({
	imports: [MikroOrmModule.forFeature([ControlPlaneLiveness])],
	controllers: [HealthController],
	providers: [ControlPlaneLivenessService],
})
export class HealthModule {}
