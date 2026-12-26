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
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Put,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import {
	type MachineDto,
	machineSchema,
	toMachineDto,
} from '../../machine/dto/machine.dto';
import {
	type ControlGpuCardDto,
	controlGpuCardSchema,
} from '../../machine/dto/machine-gpu-card.dto';
import { MachineAccessGuard } from '../../machine/guards/machine-access.guard';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { MachineGpuControlService } from '../services/reservation/machine-gpu-control.service';

@Controller('machines')
@ApiTags(OpenApiTag.MACHINES)
export class MachineGpuController {
	constructor(private readonly gpuControl: MachineGpuControlService) {}

	@Put(':id/gpu-card')
	@ApiOperation({
		summary: 'Offer a GPU of the machine, or stop renting it',
		operationId: 'controlMachineGpuCard',
	})
	@ApiParam({ name: 'id', description: 'Machine ID', type: String })
	@ApiContractResponse({ status: HttpStatus.OK, schema: machineSchema })
	@UseGuards(MachineAccessGuard)
	@RequiredOrganizationPermissions({ machines: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: (request) => request.params.id,
		requestMetadata: {
			body: (request: TypedRequest<ControlGpuCardDto>) => ({
				...request.body,
			}),
		},
	})
	async controlGpuCard(
		@Param('id', ParseUUIDPipe) id: string,
		@Body({ schema: controlGpuCardSchema }) control: ControlGpuCardDto
	): Promise<MachineDto> {
		return toMachineDto(await this.gpuControl.control(id, control));
	}
}
