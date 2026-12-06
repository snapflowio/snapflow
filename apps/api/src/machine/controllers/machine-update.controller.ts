/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Controller, Get, HttpStatus, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import {
	type MachineIdentityQueryDto,
	machineIdentityQuerySchema,
} from '../dto/machine-session.dto';
import {
	type MachineUpdateDecisionDto,
	machineUpdateDecisionSchema,
} from '../dto/machine-update-decision.dto';
import { MachineProofService } from '../services/connection/machine-proof.service';
import { MachineService } from '../services/machine.service';
import { MachineUpdateDecisionService } from '../services/updates/machine-update-decision.service';

@Controller('machines/updates/v1')
@ApiTags(OpenApiTag.MACHINES)
@PublicEndpoint()
export class MachineUpdateController {
	constructor(
		private readonly machineService: MachineService,
		private readonly machineProofService: MachineProofService,
		private readonly decisions: MachineUpdateDecisionService
	) {}

	@Get('decision')
	@ApiOperation({
		summary:
			'Ask whether the machine may start a release update now, using its enrolled machine identity',
		operationId: 'getMachineUpdateDecision',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: machineUpdateDecisionSchema,
	})
	async decision(
		@Query({ schema: machineIdentityQuerySchema })
		input: MachineIdentityQueryDto,
		@Req() request: Request
	): Promise<MachineUpdateDecisionDto> {
		const machine = await this.machineService.findOneOrFail(input.machineId);
		await this.machineProofService.verify(request, machine);
		return this.decisions.decide(machine);
	}
}
