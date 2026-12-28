/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsMachineAuthContext } from '../../common/decorators/auth-context.decorator';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import type { MachineAuthContext } from '../../common/types/machine-auth-context.types';
import { MachineSessionGuard } from '../../machine/guards/machine-session.guard';
import {
	type LogChunkIndexRequest,
	type LogChunkTargets,
	type LogChunkTargetsRequest,
	logChunkIndexRequestSchema,
	logChunkTargetsRequestSchema,
	logChunkTargetsSchema,
} from '../dto/machine-log-chunk.dto';
import { MachineLogIngestService } from '../services/machine-log-ingest.service';

@Controller('machines/workloads/logs')
@ApiTags(OpenApiTag.MACHINE_WORKLOAD_CONTROL)
@PublicEndpoint()
@SessionGuarded(MachineSessionGuard)
export class MachineLogController {
	constructor(private readonly ingest: MachineLogIngestService) {}

	@Post('targets')
	@ApiOperation({
		summary: 'Issue upload targets for log chunks of the machine',
		operationId: 'createMachineLogChunkTargets',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: logChunkTargetsSchema })
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description:
			'A log source is not assigned to this machine or left it too long ago, or the organization reached its daily log limit and the chunks must be dropped',
	})
	createTargets(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@Body({ schema: logChunkTargetsRequestSchema })
		request: LogChunkTargetsRequest
	): Promise<LogChunkTargets> {
		return this.ingest.targets(machineContext.machineId, request);
	}

	@Post('chunks')
	@ApiOperation({
		summary: 'Index uploaded log chunks of the machine',
		operationId: 'indexMachineLogChunks',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description:
			'A log source is not assigned to this machine or left it too long ago, or a chunk was not uploaded',
	})
	indexChunks(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@Body({ schema: logChunkIndexRequestSchema })
		request: LogChunkIndexRequest
	): Promise<void> {
		return this.ingest.index(machineContext.machineId, request);
	}
}
