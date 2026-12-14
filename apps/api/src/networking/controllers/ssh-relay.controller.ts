/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsMachineAuthContext } from '../../common/decorators/auth-context.decorator';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import type { MachineAuthContext } from '../../common/types/machine-auth-context.types';
import { MachineSessionGuard } from '../../machine/guards/machine-session.guard';
import {
	type MachineSshAccessDto,
	machineSshAccessSchema,
	type ResolveSshRelayDto,
	resolveSshRelaySchema,
} from '../dto/ssh-relay.dto';
import { SshRelayService } from '../services/ssh-relay.service';

@Controller('sandbox/ssh-access')
@ApiTags(OpenApiTag.MACHINE_TUNNEL_CONTROL)
@PublicEndpoint()
@SessionGuarded(MachineSessionGuard)
export class SshRelayController {
	constructor(private readonly relays: SshRelayService) {}

	@Post('relay')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: 'Validate an Edge SSH access grant for its assigned machine',
		operationId: 'resolveSshAccessRelay',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: machineSshAccessSchema,
	})
	resolve(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@Body({ schema: resolveSshRelaySchema }) input: ResolveSshRelayDto
	): Promise<MachineSshAccessDto> {
		return this.relays.resolveForMachine(input.token, machineContext.machineId);
	}
}
