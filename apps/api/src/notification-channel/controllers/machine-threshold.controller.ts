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
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Put,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { MachineAccessGuard } from '../../machine/guards/machine-access.guard';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type MachineThresholdsDto,
	machineThresholdsSchema,
} from '../dto/machine-threshold.dto';
import { MachineThresholdService } from '../services/machine-threshold.service';

const MACHINE_ID_PARAM = 'machineId';

@Controller(`machines/:${MACHINE_ID_PARAM}/thresholds`)
@UseGuards(MachineAccessGuard)
@ApiTags(OpenApiTag.MACHINES)
export class MachineThresholdController {
	constructor(private readonly thresholds: MachineThresholdService) {}

	@Get()
	@ApiOperation({
		operationId: 'getMachineThresholds',
		summary: 'Get the usage limits that raise a machine alert',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: machineThresholdsSchema,
	})
	@RequiredOrganizationPermissions({ machines: ['read'] })
	get(
		@Param(MACHINE_ID_PARAM, ParseUUIDPipe) machineId: string
	): Promise<MachineThresholdsDto> {
		return this.thresholds.get(machineId);
	}

	@Put()
	@ApiOperation({
		operationId: 'setMachineThresholds',
		summary: 'Set the usage limits that raise a machine alert',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: machineThresholdsSchema,
	})
	@RequiredOrganizationPermissions({ machines: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: (request) => request.params[MACHINE_ID_PARAM],
		requestMetadata: {
			body: ({ body }: TypedRequest<MachineThresholdsDto>) => ({ ...body }),
		},
	})
	set(
		@Param(MACHINE_ID_PARAM, ParseUUIDPipe) machineId: string,
		@Body({ schema: machineThresholdsSchema }) limits: MachineThresholdsDto
	): Promise<MachineThresholdsDto> {
		return this.thresholds.set(machineId, limits);
	}
}
