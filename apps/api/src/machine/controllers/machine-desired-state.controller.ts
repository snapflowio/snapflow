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
	Headers,
	HttpStatus,
	Query,
	Req,
	Res,
} from '@nestjs/common';
import {
	ApiHeader,
	ApiOperation,
	ApiQuery,
	ApiResponse,
	ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { IsMachineAuthContext } from '../../common/decorators/auth-context.decorator';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import type { MachineAuthContext } from '../../common/types/machine-auth-context.types';
import { CONTROL_DOCUMENT_WAIT_QUERY } from '../../infra/control-wake/utils/control-document-long-poll.util';
import { ActiveMachineSession } from '../decorators/machine-session.decorator';
import { machineDesiredStateSchema } from '../dto/machine-desired-state.dto';
import type { MachineSession } from '../entities/machine-session.entity';
import { MachineSessionGuard } from '../guards/machine-session.guard';
import { MachineDesiredStateLongPollService } from '../services/desired-state/machine-desired-state-long-poll.service';

const IF_NONE_MATCH_HEADER = 'if-none-match';

@Controller('machines/desired-state')
@ApiTags(OpenApiTag.MACHINES)
@PublicEndpoint()
@SessionGuarded(MachineSessionGuard)
export class MachineDesiredStateController {
	constructor(
		private readonly desiredState: MachineDesiredStateLongPollService
	) {}

	@Get()
	@ApiHeader({
		name: 'If-None-Match',
		description: 'Revision of the desired state the machine holds',
		required: false,
	})
	@ApiOperation({
		summary:
			'Read the desired state of the machine: its sandboxes, settlement document, tunnel plan and host settings, with only the sections changed since the held revision',
		operationId: 'getMachineDesiredState',
	})
	@ApiResponse({
		status: HttpStatus.OK,
		standardSchema: machineDesiredStateSchema,
	})
	@ApiResponse({
		status: HttpStatus.NOT_MODIFIED,
		description: 'The desired state is unchanged',
	})
	@ApiResponse({
		status: HttpStatus.SERVICE_UNAVAILABLE,
		description: 'The API is shutting down; retry after the advertised delay',
	})
	@ApiQuery(CONTROL_DOCUMENT_WAIT_QUERY)
	getDesiredState(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@ActiveMachineSession() session: MachineSession,
		@Headers(IF_NONE_MATCH_HEADER) ifNoneMatch: string | undefined,
		@Query(CONTROL_DOCUMENT_WAIT_QUERY.name)
		requestedWaitSeconds: string | undefined,
		@Req() request: Request,
		@Res() response: Response
	): Promise<void> {
		return this.desiredState.send(response, {
			machine: machineContext.machine,
			session,
			clientIp: request.ip,
			ifNoneMatch,
			requestedWaitSeconds,
		});
	}
}
