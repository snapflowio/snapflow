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
	type EdgeUsageCheckpointAcknowledgementDto,
	type EdgeUsageCheckpointDto,
	type EdgeUsageEpochDto,
	edgeUsageCheckpointAcknowledgementSchema,
	edgeUsageCheckpointSchema,
	edgeUsageEpochSchema,
} from '../dto/edge-usage.dto';
import type { EdgeSession } from '../entities/edge-session.entity';
import { EdgeSessionGuard } from '../guards/edge-session.guard';
import { EdgeUsageService } from '../services/edge/edge-usage.service';

@Controller(EDGE_CONTROLLER_PATH)
@ApiTags(OpenApiTag.EDGE_CONTROL)
export class EdgeUsageController {
	constructor(private readonly usage: EdgeUsageService) {}

	@Post('usage-epochs')
	@PublicEndpoint()
	@SessionGuarded(EdgeSessionGuard)
	@ApiHeader({ name: EDGE_SESSION_HEADER.id, required: true })
	@ApiHeader({ name: EDGE_SESSION_HEADER.token, required: true })
	@ApiOperation({
		summary:
			'Open a new usage epoch, closing earlier epochs and returning the digest the epoch chains to',
		operationId: 'openEdgeUsageEpoch',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: edgeUsageEpochSchema })
	openEpoch(
		@ActiveEdgeSession() session: EdgeSession
	): Promise<EdgeUsageEpochDto> {
		return this.usage.openEpoch(session);
	}

	@Post(EDGE_REPORT_ROUTE.USAGE_CHECKPOINTS)
	@PublicEndpoint()
	@SessionGuarded(EdgeSessionGuard)
	@ApiHeader({ name: EDGE_SESSION_HEADER.id, required: true })
	@ApiHeader({ name: EDGE_SESSION_HEADER.token, required: true })
	@ApiOperation({
		summary: 'Ingest a signed, digest-chained Edge usage checkpoint',
		operationId: 'ingestEdgeUsageCheckpoint',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: edgeUsageCheckpointAcknowledgementSchema,
	})
	ingest(
		@ActiveEdgeSession() session: EdgeSession,
		@Body({ schema: edgeUsageCheckpointSchema }) input: EdgeUsageCheckpointDto
	): Promise<EdgeUsageCheckpointAcknowledgementDto> {
		return this.usage.ingest(session, input);
	}
}
