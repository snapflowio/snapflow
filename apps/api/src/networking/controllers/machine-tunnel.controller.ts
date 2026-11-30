/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { IsMachineAuthContext } from '../../common/decorators/auth-context.decorator';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import type { MachineAuthContext } from '../../common/types/machine-auth-context.types';
import { ActiveMachineSession } from '../../machine/decorators/machine-session.decorator';
import type { MachineSession } from '../../machine/entities/machine-session.entity';
import { MachineSessionGuard } from '../../machine/guards/machine-session.guard';
import {
	IssueMachineTunnelCertificateDto,
	MachineTunnelCertificateDto,
} from '../dto/machine-tunnel-certificate.dto';
import {
	MachineTunnelBindingAcknowledgementDto,
	MachineTunnelBindingAcknowledgementResponseDto,
	MachineTunnelTargetPlanAcknowledgementDto,
	MachineTunnelTargetPlanAcknowledgementResponseDto,
} from '../dto/machine-tunnel-observation.dto';
import { MachineTunnelCertificateService } from '../services/machine-tunnel/machine-tunnel-certificate.service';
import { MachineTunnelObservationService } from '../services/machine-tunnel/machine-tunnel-observation.service';

@Controller('machines/tunnels')
@ApiTags(OpenApiTag.MACHINE_TUNNEL_CONTROL)
@PublicEndpoint()
@SessionGuarded(MachineSessionGuard)
export class MachineTunnelController {
	constructor(
		private readonly observations: MachineTunnelObservationService,
		private readonly certificates: MachineTunnelCertificateService
	) {}

	@Post('certificates')
	@HttpCode(HttpStatus.CREATED)
	@ApiOperation({
		summary: 'Issue a binding-fenced machine tunnel workload certificate',
		operationId: 'issueMachineTunnelCertificate',
	})
	@ApiResponse({
		status: HttpStatus.CREATED,
		type: MachineTunnelCertificateDto,
	})
	issueCertificate(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@ActiveMachineSession() session: MachineSession,
		@Body() input: IssueMachineTunnelCertificateDto
	): Promise<MachineTunnelCertificateDto> {
		return this.certificates.issue(machineContext.machineId, session, input);
	}

	@Post('acknowledgements')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: 'Acknowledge an established binding-fenced tunnel connection',
		operationId: 'acknowledgeMachineTunnelBinding',
	})
	@ApiResponse({
		status: HttpStatus.OK,
		type: MachineTunnelBindingAcknowledgementResponseDto,
	})
	acknowledge(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@ActiveMachineSession() session: MachineSession,
		@Body() input: MachineTunnelBindingAcknowledgementDto
	): Promise<MachineTunnelBindingAcknowledgementResponseDto> {
		return this.observations.acknowledge(
			machineContext.machineId,
			session,
			input
		);
	}

	@Post('target-plan-acknowledgements')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: 'Acknowledge an atomically installed machine tunnel target plan',
		operationId: 'acknowledgeMachineTunnelTargetPlan',
	})
	@ApiResponse({
		status: HttpStatus.OK,
		type: MachineTunnelTargetPlanAcknowledgementResponseDto,
	})
	acknowledgeTargetPlan(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@ActiveMachineSession() session: MachineSession,
		@Body() input: MachineTunnelTargetPlanAcknowledgementDto
	): Promise<MachineTunnelTargetPlanAcknowledgementResponseDto> {
		return this.observations.acknowledgeTargetPlan(
			machineContext.machineId,
			session,
			input
		);
	}
}
