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
import { EgressModule } from '../egress.module';
import { EgressTierJob } from './jobs/egress-tier.job';

@Module({
	imports: [RedisConnectionModule, EgressModule],
	providers: [EgressTierJob],
})
export class EgressSchedulerModule {}
