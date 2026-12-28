/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, HttpStatus, Post } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import {
	EDGE_CONTROLLER_PATH,
	EDGE_REPORT_ROUTE,
	EDGE_SESSION_HEADER,
} from '../../networking/constants/edge.constants';
import { EdgeSessionGuard } from '../../networking/guards/edge-session.guard';
import {
	type RequestMetricsReportDto,
	requestMetricsReportSchema,
} from '../dto/request-metrics.dto';
import { RequestMetricService } from '../services/request-metric.service';

@Controller(`${EDGE_CONTROLLER_PATH}/${EDGE_REPORT_ROUTE.REQUEST_METRICS}`)
@ApiTags(OpenApiTag.EDGE_CONTROL)
@PublicEndpoint()
@SessionGuarded(EdgeSessionGuard)
export class EdgeRequestMetricController {
	constructor(private readonly metrics: RequestMetricService) {}

	@Post()
	@ApiHeader({ name: EDGE_SESSION_HEADER.id, required: true })
	@ApiHeader({ name: EDGE_SESSION_HEADER.token, required: true })
	@ApiOperation({
		summary: 'Report the response counts and response times of services',
		description:
			'Holds totals per service and minute, without addresses, paths or user agents. Services that no longer exist are ignored.',
		operationId: 'reportEdgeRequestMetrics',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	report(
		@Body({ schema: requestMetricsReportSchema })
		report: RequestMetricsReportDto
	): Promise<void> {
		return this.metrics.ingest(report);
	}
}
