/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Global, Module } from '@nestjs/common';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { MachineModule } from '../machine/machine.module';
import { SettlementChainModule } from '../settlement/settlement-chain.module';
import { UsagePeriodFinalizer } from '../usage/services/usage-period-finalizer.service';
import { BillingModule } from './billing.module';
import { AdminBillingController } from './controllers/admin-billing.controller';
import { EarlySessionFailureService } from './services/usage/early-session-failure.service';
import { UsageBillingService } from './services/usage/usage-billing.service';
import { UsageReconciliationService } from './services/usage/usage-reconciliation.service';

@Global()
@Module({
	imports: [
		BillingModule,
		MachineModule,
		RedisConnectionModule,
		SettlementChainModule,
	],
	controllers: [AdminBillingController],
	providers: [
		EarlySessionFailureService,
		UsageBillingService,
		UsageReconciliationService,
		{ provide: UsagePeriodFinalizer, useExisting: UsageBillingService },
	],
	exports: [
		EarlySessionFailureService,
		UsagePeriodFinalizer,
		UsageReconciliationService,
	],
})
export class BillingUsageModule {}
