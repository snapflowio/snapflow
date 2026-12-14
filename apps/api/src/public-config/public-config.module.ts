/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { SettlementChainModule } from '../settlement/settlement-chain.module';
import { PublicConfigController } from './controllers/public-config.controller';

@Module({
	imports: [SettingsModule, SettlementChainModule],
	controllers: [PublicConfigController],
})
export class PublicConfigModule {}
