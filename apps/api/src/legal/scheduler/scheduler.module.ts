/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { RedisConnectionModule } from '../../infra/redis/redis.module';
import { LegalModule } from '../legal.module';
import { LegalChangeNoticeJob } from './jobs/legal-change-notice.job';

@Module({
	imports: [LegalModule, RedisConnectionModule],
	providers: [LegalChangeNoticeJob],
})
export class LegalSchedulerModule {}
