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
	Delete,
	HttpCode,
	HttpStatus,
	Post,
	Req,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import { MachinePayoutStateService } from '../../settlement/services/payouts/machine-payout-state.service';
import { PayoutReadinessService } from '../../settlement/services/payouts/payout-readiness.service';
import { ActiveMachineSession } from '../decorators/machine-session.decorator';
import { MachineIdentityStatusDto } from '../dto/machine-identity-status.dto';
import {
	CreateMachineSessionDto,
	MachineSessionDto,
	RenewMachineSessionDto,
} from '../dto/machine-session.dto';
import type { MachineSession } from '../entities/machine-session.entity';
import {
	MachineSessionGuard,
	MachineSessionRenewalGuard,
} from '../guards/machine-session.guard';
import { MachineProofService } from '../services/connection/machine-proof.service';
import { MachineSessionService } from '../services/connection/machine-session.service';
import { MachineService } from '../services/machine.service';
import { MachineDirectoryService } from '../services/machine-directory.service';

@Controller('machines')
@ApiTags(OpenApiTag.MACHINES)
@PublicEndpoint()
export class MachineSessionController {
	constructor(
		private readonly machineService: MachineService,
		private readonly machineDirectory: MachineDirectoryService,
		private readonly machineSessionService: MachineSessionService,
		private readonly machineProofService: MachineProofService,
		private readonly payoutReadiness: PayoutReadinessService,
		private readonly payoutStates: MachinePayoutStateService
	) {}

	@Post('session')
	@HttpCode(HttpStatus.CREATED)
	@ApiOperation({
		summary: 'Create a short-lived machine session',
		operationId: 'createMachineSession',
	})
	@ApiResponse({ status: HttpStatus.CREATED, type: MachineSessionDto })
	async create(
		@Body() input: CreateMachineSessionDto,
		@Req() request: Request
	): Promise<MachineSessionDto> {
		return this.machineSessionService.create(input.machineId, request);
	}

	@Post('identity/status')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: 'Read machine status using its enrolled machine identity',
		operationId: 'getMachineIdentityStatus',
	})
	@ApiResponse({ status: HttpStatus.OK, type: MachineIdentityStatusDto })
	async status(
		@Body() input: CreateMachineSessionDto,
		@Req() request: Request
	): Promise<MachineIdentityStatusDto> {
		const machine = await this.machineService.findOneOrFail(input.machineId);
		await this.machineProofService.verify(request, machine);
		const [full, payouts, payoutState] = await Promise.all([
			this.machineDirectory.toFullDto(machine),
			this.payoutReadiness.forOrganization(machine.organizationId),
			this.payoutStates.forMachine(machine),
		]);
		return { ...full, payouts, payoutState };
	}

	@Post('session/renew')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: 'Renew the active machine session',
		operationId: 'renewMachineSession',
	})
	@ApiResponse({ status: HttpStatus.OK, type: RenewMachineSessionDto })
	@SessionGuarded(MachineSessionRenewalGuard)
	async renew(
		@ActiveMachineSession() session: MachineSession
	): Promise<RenewMachineSessionDto> {
		return this.machineSessionService.renew(session);
	}

	@Delete('session')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({
		summary: 'Close the active machine session',
		operationId: 'closeMachineSession',
	})
	@ApiResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Machine session closed',
	})
	@SessionGuarded(MachineSessionGuard)
	async close(@ActiveMachineSession() session: MachineSession): Promise<void> {
		await this.machineSessionService.close(session);
	}
}
