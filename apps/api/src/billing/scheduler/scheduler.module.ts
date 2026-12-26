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
import { BillingModule } from '../billing.module';
import { BillingUsageModule } from '../billing-usage.module';
import { BillingEvidenceRetentionJob } from './jobs/billing-evidence-retention.job';
import { EarlySessionFailureJob } from './jobs/early-session-failure.job';
import { UsageReconciliationJob } from './jobs/usage-reconciliation.job';
import { VatIdRetryJob } from './jobs/vat-id-retry.job';
import { VolumeUsageJob } from './jobs/volume-usage.job';
import { ConsumptionTaxMetricsService } from './services/consumption-tax-metrics.service';
import { UsageReconciliationMetricsService } from './services/usage-reconciliation-metrics.service';

@Module({
	imports: [RedisConnectionModule, BillingModule, BillingUsageModule],
	providers: [
		BillingEvidenceRetentionJob,
		ConsumptionTaxMetricsService,
		EarlySessionFailureJob,
		UsageReconciliationJob,
		UsageReconciliationMetricsService,
		VatIdRetryJob,
		VolumeUsageJob,
	],
})
export class BillingSchedulerModule {}
