/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Controller,
	Get,
	HttpStatus,
	Param,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
	type ServiceLogQuery,
	serviceLogQuerySchema,
} from '@snapflow/schemas/log/schemas/log-query.schema';
import {
	type MetricQuery,
	metricQuerySchema,
	type RequestMetricQuery,
	requestMetricQuerySchema,
} from '@snapflow/schemas/metric/schemas/metric-query.schema';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { type LogLinesDto, logLinesSchema } from '../../log/dto/log-line.dto';
import {
	type RequestMetricsDto,
	requestMetricsSchema,
} from '../../metric/dto/request-metrics.dto';
import {
	type WorkloadMetricsDto,
	workloadMetricsSchema,
} from '../../metric/dto/workload-metrics.dto';
import { RequestMetricService } from '../../metric/services/request-metric.service';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { ServiceAccessGuard } from '../guards/service-access.guard';
import { ServiceTelemetryService } from '../services/runtime/service-telemetry.service';

@Controller('services')
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ServiceTelemetryController {
	constructor(
		private readonly telemetry: ServiceTelemetryService,
		private readonly requestMetrics: RequestMetricService
	) {}

	@Get(':serviceId/logs')
	@ApiOperation({
		summary: 'Read service logs',
		description:
			'Returns the most recent output lines of the service, across its versions, filtered by deployment, container, age and text.',
		operationId: 'getServiceLogs',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: logLinesSchema })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	getServiceLogs(
		@Param('serviceId') serviceId: string,
		@Query({ schema: serviceLogQuerySchema }) query: ServiceLogQuery
	): Promise<LogLinesDto> {
		return this.telemetry.readLogs(serviceId, query);
	}

	@Get(':serviceId/metrics')
	@ApiOperation({
		summary: 'Read service metrics',
		description:
			'Returns CPU, memory, block IO and network samples of every container of the running version of the service.',
		operationId: 'getServiceMetrics',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: workloadMetricsSchema })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	getServiceMetrics(
		@Param('serviceId') serviceId: string,
		@Query({ schema: metricQuerySchema }) query: MetricQuery
	): Promise<WorkloadMetricsDto> {
		return this.telemetry.readMetrics(serviceId, query);
	}

	@Get(':serviceId/request-metrics')
	@ApiOperation({
		summary: 'Read the request metrics of a service',
		description:
			'Returns how many requests the domains of the service answered, by status class, and how long the service took to answer. Nothing about the visitors is stored.',
		operationId: 'getServiceRequestMetrics',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: requestMetricsSchema })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	getServiceRequestMetrics(
		@Param('serviceId') serviceId: string,
		@Query({ schema: requestMetricQuerySchema }) query: RequestMetricQuery
	): Promise<RequestMetricsDto> {
		return this.requestMetrics.read(serviceId, query);
	}
}
