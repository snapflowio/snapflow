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
import { EscrowTermsService } from './services/chain/escrow-terms.service';
import { ChainBlockTimeService } from './services/escrow/chain-block-time.service';
import { ChainClockService } from './services/escrow/chain-clock.service';
import { EscrowLogReaderService } from './services/escrow/escrow-log-reader.service';
import { SafeWalletChainService } from './services/wallets/safe-wallet-chain.service';

@Module({
	imports: [RedisConnectionModule, SettingsModule],
	providers: [
		chainClientProvider,
		ChainBlockTimeService,
		ChainClockService,
		EscrowLogReaderService,
		SafeWalletChainService,
		SettlementAlertService,
		ChainIdentityCheckService,
		EscrowTermsService,
	],
	exports: [
		SETTLEMENT_PUBLIC_CLIENT,
		ChainBlockTimeService,
		ChainClockService,
		ChainIdentityCheckService,
		EscrowLogReaderService,
		EscrowTermsService,
		SafeWalletChainService,
		SettlementAlertService,
	],
})
export class SettlementChainModule {}
