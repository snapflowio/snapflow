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
	HttpStatus,
	Post,
	Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import { MachinePayoutStateService } from '../../settlement/services/payouts/machine-payout-state.service';
import { PayoutReadinessService } from '../../settlement/services/payouts/payout-readiness.service';
import { EraseOrderAccess } from '../decorators/erase-order-access.decorator';
import { ActiveMachineSession } from '../decorators/machine-session.decorator';
import {
	type MachineIdentityStatusDto,
	machineIdentityStatusSchema,
} from '../dto/machine-identity-status.dto';
import {
	type CreateMachineSessionDto,
	createMachineSessionSchema,
	type MachineSessionDto,
	machineSessionSchema,
	type RenewMachineSessionDto,
	renewMachineSessionSchema,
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
	@ApiOperation({
		summary: 'Create a short-lived machine session',
		operationId: 'createMachineSession',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: machineSessionSchema,
	})
	async create(
		@Body({ schema: createMachineSessionSchema })
		input: CreateMachineSessionDto,
		@Req() request: Request
	): Promise<MachineSessionDto> {
		return this.machineSessionService.create(input.machineId, request);
	}

	@Post('identity/status')
	@ApiOperation({
		summary: 'Read machine status using its enrolled machine identity',
		operationId: 'getMachineIdentityStatus',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: machineIdentityStatusSchema,
	})
	async status(
		@Body({ schema: createMachineSessionSchema })
		input: CreateMachineSessionDto,
		@Req() request: Request
	): Promise<MachineIdentityStatusDto> {
		const machine = await this.machineService.findOneOrFail(input.machineId);
		await this.machineProofService.verify(request, machine);
		await this.machineSessionService.assertNotEraseOrdered(machine);
		const [full, payouts, payoutState] = await Promise.all([
			this.machineDirectory.toFullDto(machine),
			this.payoutReadiness.forOrganization(machine.organizationId),
			this.payoutStates.forMachine(machine),
		]);
		return { ...full, payouts, payoutState };
	}

	@Post('session/renew')
	@ApiOperation({
		summary: 'Renew the active machine session',
		operationId: 'renewMachineSession',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: renewMachineSessionSchema,
	})
	@SessionGuarded(MachineSessionRenewalGuard)
	@EraseOrderAccess()
	async renew(
		@ActiveMachineSession() session: MachineSession
	): Promise<RenewMachineSessionDto> {
		return this.machineSessionService.renew(session);
	}

	@Delete('session')
	@ApiOperation({
		summary: 'Close the active machine session',
		operationId: 'closeMachineSession',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Machine session closed',
	})
	@SessionGuarded(MachineSessionGuard)
	@EraseOrderAccess()
	async close(@ActiveMachineSession() session: MachineSession): Promise<void> {
		await this.machineSessionService.close(session);
	}
}
