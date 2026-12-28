/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { SettingsModule } from '../settings/settings.module';
import { SETTLEMENT_PUBLIC_CLIENT } from './constants/settlement.constants';
import { chainClientProvider } from './providers/chain-client.provider';
import { SettlementAlertService } from './services/alerts/settlement-alert.service';
import { ChainIdentityCheckService } from './services/chain/chain-identity-check.service';
import { ChainPaceService } from './services/chain/chain-pace.service';
import { SettlementTermsService } from './services/chain/settlement-terms.service';
import { ChainBlockTimeService } from './services/escrow/chain-block-time.service';
import { ChainClockService } from './services/escrow/chain-clock.service';
import { SettlementLogReaderService } from './services/events/settlement-log-reader.service';
import { SafeWalletChainService } from './services/wallets/safe-wallet-chain.service';

@Module({
	imports: [RedisConnectionModule, SettingsModule],
	providers: [
		chainClientProvider,
		ChainBlockTimeService,
		ChainClockService,
		ChainPaceService,
		SettlementLogReaderService,
		SafeWalletChainService,
		SettlementAlertService,
		ChainIdentityCheckService,
		SettlementTermsService,
	],
	exports: [
		SETTLEMENT_PUBLIC_CLIENT,
		ChainBlockTimeService,
		ChainClockService,
		ChainPaceService,
		ChainIdentityCheckService,
		SettlementLogReaderService,
		SettlementTermsService,
		SafeWalletChainService,
		SettlementAlertService,
	],
})
export class SettlementChainModule {}
