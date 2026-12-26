/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LocationModule } from '../location/location.module';
import { OrganizationModule } from '../organization/organization.module';
import { ServiceModule } from '../service/service.module';
import { EnvironmentRelocationController } from './controllers/environment-relocation.controller';
import { EnvironmentModule } from './environment.module';
import { EnvironmentRelocationService } from './services/environment-relocation.service';

@Module({
	imports: [
		AuthModule,
		EnvironmentModule,
		LocationModule,
		OrganizationModule,
		ServiceModule,
	],
	controllers: [EnvironmentRelocationController],
	providers: [EnvironmentRelocationService],
})
export class EnvironmentRelocationModule {}
