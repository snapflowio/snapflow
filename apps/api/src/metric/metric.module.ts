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
import { MachineModule } from '../machine/machine.module';
import { NetworkingModule } from '../networking/networking.module';
import { EdgeRequestMetricController } from './controllers/edge-request-metric.controller';
import { MachineMetricController } from './controllers/machine-metric.controller';
import { ServiceRequestMetric } from './entities/service-request-metric.entity';
import { WorkloadMetricSample } from './entities/workload-metric-sample.entity';
import { MachineMetricIngestService } from './services/machine-metric-ingest.service';
import { MetricReaderService } from './services/metric-reader.service';
import { MetricRetentionService } from './services/metric-retention.service';
import { RequestMetricService } from './services/request-metric.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([ServiceRequestMetric, WorkloadMetricSample]),
		MachineModule,
		NetworkingModule,
	],
	controllers: [EdgeRequestMetricController, MachineMetricController],
	providers: [
		MachineMetricIngestService,
		MetricReaderService,
		MetricRetentionService,
		RequestMetricService,
	],
	exports: [MetricReaderService, MetricRetentionService, RequestMetricService],
})
export class MetricModule {}
