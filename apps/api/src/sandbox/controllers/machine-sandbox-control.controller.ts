/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Body,
	Controller,
	Get,
	HttpCode,
	HttpStatus,
	Param,
	Post,
	Query,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { IsMachineAuthContext } from '../../common/decorators/auth-context.decorator';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import type { MachineAuthContext } from '../../common/types/machine-auth-context.types';
import { ActiveMachineSession } from '../../machine/decorators/machine-session.decorator';
import {
	MachineObservedStatusReportDto,
	MachineObservedStatusResultDto,
	MachineSandboxSecretsDto,
	MachineSandboxSecretsQueryDto,
} from '../../machine/dto/machine-sandbox-control.dto';
import type { MachineSession } from '../../machine/entities/machine-session.entity';
import { MachineSessionGuard } from '../../machine/guards/machine-session.guard';
import { MachineSandboxSecretsService } from '../../machine/services/desired-state/machine-sandbox-secrets.service';
import { SandboxObservedStatusService } from '../services/state/sandbox-observed-status.service';

@Controller('machines/sandboxes')
@ApiTags(OpenApiTag.MACHINE_SANDBOX_CONTROL)
@PublicEndpoint()
@SessionGuarded(MachineSessionGuard)
export class MachineSandboxControlController {
	constructor(
		private readonly observedStatus: SandboxObservedStatusService,
		private readonly secrets: MachineSandboxSecretsService
	) {}

	@Post('observed-status')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: 'Report the observed status of the sandboxes on the machine',
		operationId: 'reportMachineObservedStatus',
	})
	@ApiResponse({ status: HttpStatus.OK, type: MachineObservedStatusResultDto })
	reportObservedStatus(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@ActiveMachineSession() session: MachineSession,
		@Body() input: MachineObservedStatusReportDto
	): Promise<MachineObservedStatusResultDto> {
		return this.observedStatus.report(
			machineContext.machineId,
			session,
			input.report
		);
	}

	@Get(':sandboxId/secrets')
	@ApiOperation({
		summary: 'Read the secrets of the sandbox generation the machine converges',
		operationId: 'getMachineSandboxSecrets',
	})
	@ApiParam({ name: 'sandboxId', description: 'ID of the sandbox' })
	@ApiResponse({ status: HttpStatus.OK, type: MachineSandboxSecretsDto })
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description: 'The assignment or spec generation is not current',
	})
	getSecrets(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@ActiveMachineSession() session: MachineSession,
		@Param('sandboxId') sandboxId: string,
		@Query() query: MachineSandboxSecretsQueryDto
	): Promise<MachineSandboxSecretsDto> {
		return this.secrets.deliver(
			machineContext.machineId,
			session,
			sandboxId,
			query
		);
	}
}
