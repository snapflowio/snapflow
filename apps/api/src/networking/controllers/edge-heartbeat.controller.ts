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
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import {
	EDGE_CONTROLLER_PATH,
	EDGE_REPORT_ROUTE,
	EDGE_SESSION_HEADER,
} from '../constants/edge.constants';
import { ActiveEdgeSession } from '../decorators/edge-session.decorator';
import {
	type EdgeHeartbeatDto,
	type EdgeHeartbeatResponseDto,
	edgeHeartbeatResponseSchema,
	edgeHeartbeatSchema,
} from '../dto/edge-heartbeat.dto';
import type { EdgeSession } from '../entities/edge-session.entity';
import { EdgeSessionGuard } from '../guards/edge-session.guard';
import { EdgeHeartbeatService } from '../services/edge/edge-heartbeat.service';

@Controller(EDGE_CONTROLLER_PATH)
@ApiTags(OpenApiTag.EDGE_CONTROL)
export class EdgeHeartbeatController {
	constructor(private readonly heartbeatService: EdgeHeartbeatService) {}

	@Post(EDGE_REPORT_ROUTE.HEARTBEAT)
	@PublicEndpoint()
	@SessionGuarded(EdgeSessionGuard)
	@ApiHeader({
		name: EDGE_SESSION_HEADER.id,
		description: 'Identifies the active short-lived Edge session',
		required: true,
	})
	@ApiHeader({
		name: EDGE_SESSION_HEADER.token,
		description: 'Proves ownership of the active short-lived Edge session',
		required: true,
	})
	@ApiOperation({
		summary: 'Record Edge listener, capacity, and binding observations',
		operationId: 'reportEdgeHeartbeat',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: edgeHeartbeatResponseSchema,
	})
	record(
		@ActiveEdgeSession() session: EdgeSession,
		@Body({ schema: edgeHeartbeatSchema }) input: EdgeHeartbeatDto
	): Promise<EdgeHeartbeatResponseDto> {
		return this.heartbeatService.record(session, input);
	}
}
