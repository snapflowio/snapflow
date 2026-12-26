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
import { AuditModule } from '../audit/audit.module';
import { AdminSupportAccessGrantController } from './controllers/admin-support-access-grant.controller';
import { SupportAccessGrantController } from './controllers/support-access-grant.controller';
import { SupportAccessGrant } from './entities/support-access-grant.entity';
import { SupportAccessNoticeListener } from './managers/support-access-notice.listener';
import { SupportAccessGrantService } from './services/support-access-grant.service';

@Module({
	imports: [MikroOrmModule.forFeature([SupportAccessGrant]), AuditModule],
	controllers: [
		SupportAccessGrantController,
		AdminSupportAccessGrantController,
	],
	providers: [SupportAccessGrantService, SupportAccessNoticeListener],
})
export class SupportAccessModule {}
