/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsMachineAuthContext } from '../../common/decorators/auth-context.decorator';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import type { MachineAuthContext } from '../../common/types/machine-auth-context.types';
import { MachineSessionGuard } from '../../machine/guards/machine-session.guard';
import {
	type WorkloadMetricsReport,
	workloadMetricsReportSchema,
} from '../dto/machine-workload-metrics.dto';
import { MachineMetricIngestService } from '../services/machine-metric-ingest.service';

@Controller('machines/workloads/metrics')
@ApiTags(OpenApiTag.MACHINE_WORKLOAD_CONTROL)
@PublicEndpoint()
@SessionGuarded(MachineSessionGuard)
export class MachineMetricController {
	constructor(private readonly ingest: MachineMetricIngestService) {}

	@Post()
	@ApiOperation({
		summary: 'Report per-container metric samples of the machine workloads',
		description:
			'Samples of workloads that are not assigned to the machine are ignored.',
		operationId: 'reportMachineWorkloadMetrics',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	report(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@Body({ schema: workloadMetricsReportSchema }) report: WorkloadMetricsReport
	): Promise<void> {
		return this.ingest.ingest(machineContext.machineId, report);
	}
}
