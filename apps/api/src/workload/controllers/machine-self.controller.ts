/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, HttpStatus, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsMachineAuthContext } from '../../common/decorators/auth-context.decorator';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import type { MachineAuthContext } from '../../common/types/machine-auth-context.types';
import { ActiveMachineSession } from '../../machine/decorators/machine-session.decorator';
import {
	type MachineDto,
	machineSchema,
	toMachineDto,
} from '../../machine/dto/machine.dto';
import {
	type MachineHealthcheckDto,
	machineHealthcheckSchema,
} from '../../machine/dto/machine-health.dto';
import {
	type MachineUpdateStatusDto,
	machineUpdateStatusSchema,
} from '../../machine/dto/machine-update-status.dto';
import type { MachineSession } from '../../machine/entities/machine-session.entity';
import { MachineSessionGuard } from '../../machine/guards/machine-session.guard';
import { MachineService } from '../../machine/services/machine.service';
import { MachineAdministrationService } from '../../machine/services/machine-administration.service';
import { MachineHealthService } from '../../machine/services/machine-health.service';
import { MachineQualificationService } from '../../machine/services/qualification/machine-qualification.service';
import { MachineCapacityService } from '../../placement/services/machine-capacity.service';

@Controller('machines')
@ApiTags(OpenApiTag.MACHINES)
@PublicEndpoint()
@SessionGuarded(MachineSessionGuard)
export class MachineSelfController {
	constructor(
		private readonly machineService: MachineService,
		private readonly machineAdministration: MachineAdministrationService,
		private readonly machineHealthService: MachineHealthService,
		private readonly machineCapacityService: MachineCapacityService,
		private readonly machineQualificationService: MachineQualificationService
	) {}

	@Patch('me/update-status')
	@ApiOperation({
		summary: 'Publish the authenticated machine update transaction status',
		operationId: 'reportAuthenticatedMachineUpdateStatus',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: machineSchema })
	async reportUpdateStatus(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@Body({ schema: machineUpdateStatusSchema }) status: MachineUpdateStatusDto
	): Promise<MachineDto> {
		return toMachineDto(
			await this.machineAdministration.reportUpdateStatus(
				machineContext.machineId,
				status
			)
		);
	}

	@Post('healthcheck')
	@ApiOperation({
		summary: 'Publish machine health, readiness, and resource metrics',
		operationId: 'machineHealthcheck',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Healthcheck received',
	})
	async healthcheck(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@ActiveMachineSession() session: MachineSession,
		@Body({ schema: machineHealthcheckSchema })
		healthcheck: MachineHealthcheckDto
	): Promise<void> {
		await this.machineHealthService.updateMachineHealth(
			machineContext.machineId,
			session,
			healthcheck
		);
		await this.machineCapacityService.recordObservation(
			await this.machineService.findOneOrFail(machineContext.machineId),
			session
		);
		await this.machineQualificationService.ensureChallenge(
			machineContext.machineId,
			session
		);
	}
}
