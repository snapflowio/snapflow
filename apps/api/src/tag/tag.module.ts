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
import { OrganizationModule } from '../organization/organization.module';
import { TagController } from './controllers/tag.controller';
import { Tag } from './entities/tag.entity';
import { TagService } from './services/tag.service';

@Module({
	imports: [MikroOrmModule.forFeature([Tag]), OrganizationModule],
	controllers: [TagController],
	providers: [TagService],
	exports: [TagService],
})
export class TagModule {}
