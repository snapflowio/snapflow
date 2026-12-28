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
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import { EDGE_SESSION_HEADER } from '../constants/edge.constants';
import { ActiveEdgeSession } from '../decorators/edge-session.decorator';
import {
	type CompleteEdgeEnrollmentDto,
	type CreateEdgeSessionDto,
	completeEdgeEnrollmentSchema,
	createEdgeSessionSchema,
	type EdgeEnrollmentDto,
	type EdgeSessionDto,
	edgeEnrollmentSchema,
	edgeSessionSchema,
	type RenewEdgeSessionDto,
	renewEdgeSessionSchema,
} from '../dto/edge-identity.dto';
import type { EdgeSession } from '../entities/edge-session.entity';
import { EdgeSessionGuard } from '../guards/edge-session.guard';
import { EdgeEnrollmentService } from '../services/edge/edge-enrollment.service';
import { EdgeSessionService } from '../services/edge/edge-session.service';

@Controller('edge')
@ApiTags(OpenApiTag.EDGE_CONTROL)
export class EdgeIdentityController {
	constructor(
		private readonly enrollmentService: EdgeEnrollmentService,
		private readonly sessionService: EdgeSessionService
	) {}

	@Post('enrollment')
	@PublicEndpoint()
	@ThrottlerScope(RateLimitThrottler.EDGE_ENROLLMENT)
	@ApiOperation({
		summary: 'Complete one-time Edge machine enrollment',
		operationId: 'completeEdgeEnrollment',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: edgeEnrollmentSchema })
	completeEnrollment(
		@Body({ schema: completeEdgeEnrollmentSchema })
		input: CompleteEdgeEnrollmentDto
	): Promise<EdgeEnrollmentDto> {
		return this.enrollmentService.complete(input);
	}

	@Post('session')
	@PublicEndpoint()
	@ThrottlerScope(RateLimitThrottler.EDGE_SESSION)
	@ApiOperation({
		summary: 'Create a short-lived Edge control session',
		operationId: 'createEdgeSession',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: edgeSessionSchema,
	})
	createSession(
		@Body({ schema: createEdgeSessionSchema }) input: CreateEdgeSessionDto
	): Promise<EdgeSessionDto> {
		return this.sessionService.create(input);
	}

	@Post('session/renew')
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
		summary: 'Renew the active Edge control session',
		operationId: 'renewEdgeSession',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: renewEdgeSessionSchema,
	})
	renewSession(
		@ActiveEdgeSession() session: EdgeSession
	): Promise<RenewEdgeSessionDto> {
		return this.sessionService.renew(session);
	}
}
