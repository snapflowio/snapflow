/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, Get, HttpStatus, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsMachineAuthContext } from '../../common/decorators/auth-context.decorator';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import type { MachineAuthContext } from '../../common/types/machine-auth-context.types';
import {
	type ControlGpuCardDto,
	controlGpuCardSchema,
	type MachineGpuDto,
	machineGpuSchema,
	type RentMachineGpuDto,
	rentMachineGpuSchema,
	toMachineGpuDto,
} from '../../machine/dto/machine-gpu-card.dto';
import { MachineSessionGuard } from '../../machine/guards/machine-session.guard';
import { MachineHostSettingsService } from '../../machine/services/host-settings/machine-host-settings.service';
import { MachineService } from '../../machine/services/machine.service';
import { MachineGpuControlService } from '../services/reservation/machine-gpu-control.service';

@Controller('machines/me/gpu')
@ApiTags(OpenApiTag.MACHINES)
@PublicEndpoint()
@SessionGuarded(MachineSessionGuard)
export class MachineSelfGpuController {
	constructor(
		private readonly machines: MachineService,
		private readonly hostSettings: MachineHostSettingsService,
		private readonly gpuControl: MachineGpuControlService
	) {}

	@Get()
	@ApiOperation({
		summary: 'Read the GPUs of the authenticated machine',
		operationId: 'getAuthenticatedMachineGpu',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: machineGpuSchema })
	async gpu(
		@IsMachineAuthContext() { machineId }: MachineAuthContext
	): Promise<MachineGpuDto> {
		return toMachineGpuDto(await this.machines.findOneOrFail(machineId));
	}

	@Put()
	@ApiOperation({
		summary: 'Change how the authenticated machine rents its GPUs',
		operationId: 'rentAuthenticatedMachineGpu',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: machineGpuSchema })
	async rent(
		@IsMachineAuthContext() { machineId }: MachineAuthContext,
		@Body({ schema: rentMachineGpuSchema }) rent: RentMachineGpuDto
	): Promise<MachineGpuDto> {
		return toMachineGpuDto(await this.hostSettings.setRentGpu(machineId, rent));
	}

	@Put('card')
	@ApiOperation({
		summary: 'Offer a GPU of the authenticated machine, or stop renting it',
		operationId: 'controlAuthenticatedMachineGpuCard',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: machineGpuSchema })
	async control(
		@IsMachineAuthContext() { machineId }: MachineAuthContext,
		@Body({ schema: controlGpuCardSchema }) control: ControlGpuCardDto
	): Promise<MachineGpuDto> {
		return toMachineGpuDto(await this.gpuControl.control(machineId, control));
	}
}
