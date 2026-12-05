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
	Get,
	HttpCode,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Patch,
	Query,
} from '@nestjs/common';
import {
	ApiBearerAuth,
	ApiOperation,
	ApiParam,
	ApiResponse,
	ApiTags,
} from '@nestjs/swagger';
import {
	type CursorPageQuery,
	cursorPageQuerySchema,
} from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { Audit, TypedRequest } from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	type MachineListQueryDto,
	machineListQuerySchema,
} from '../dto/machine.dto';
import {
	type MachineFullPageDto,
	machineFullPageSchema,
} from '../dto/machine-full.dto';
import {
	type UpdateMachineDrainingDto,
	type UpdateMachineSchedulingDto,
	updateMachineDrainingSchema,
	updateMachineSchedulingSchema,
} from '../dto/machine-lifecycle.dto';
import {
	type MachineReliabilityEventPageDto,
	machineReliabilityEventPageSchema,
} from '../dto/machine-trust.dto';
import { MachineAdministrationService } from '../services/machine-administration.service';
import { MachineDirectoryService } from '../services/machine-directory.service';
import { MachineTrustService } from '../services/machine-trust.service';

@Controller('admin/machines')
@ApiTags(OpenApiTag.ADMIN)
@ApiBearerAuth()
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminMachineController {
	constructor(
		private readonly machineDirectory: MachineDirectoryService,
		private readonly machineAdministration: MachineAdministrationService,
		private readonly machineTrustService: MachineTrustService
	) {}

	@Get(':id/reliability-events')
	@ApiOperation({
		summary: 'List evidence-linked machine reliability events',
		operationId: 'adminListMachineReliabilityEvents',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: machineReliabilityEventPageSchema,
	})
	listReliabilityEvents(
		@Param('id', ParseUUIDPipe) id: string,
		@Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery
	): Promise<MachineReliabilityEventPageDto> {
		return this.machineTrustService.listReliabilityEvents(
			id,
			query.limit,
			query.cursor
		);
	}

	@Get()
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: 'List all machines',
		operationId: 'adminListMachines',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: machineFullPageSchema,
	})
	async findAll(
		@Query({ schema: machineListQuerySchema }) query: MachineListQueryDto
	): Promise<MachineFullPageDto> {
		return this.machineDirectory.findAllFull(
			query.limit,
			query.cursor,
			query.location
		);
	}

	@Patch(':id/scheduling')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({
		summary: 'Update machine scheduling status',
		operationId: 'adminUpdateMachineScheduling',
	})
	@ApiResponse({
		status: HttpStatus.NO_CONTENT,
	})
	@Audit({
		action: AuditAction.UPDATE_SCHEDULING,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: (req) => req.params.id,
		requestMetadata: {
			body: (req: TypedRequest<UpdateMachineSchedulingDto>) => ({
				unschedulable: req.body?.unschedulable,
			}),
		},
	})
	async updateSchedulingStatus(
		@Param('id', ParseUUIDPipe) id: string,
		@Body({ schema: updateMachineSchedulingSchema })
		body: UpdateMachineSchedulingDto
	): Promise<void> {
		await this.machineAdministration.updateSchedulingStatus(
			id,
			body.unschedulable
		);
	}

	@Patch(':id/draining')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({
		summary: 'Drain a machine or return it to service',
		operationId: 'adminUpdateMachineDraining',
	})
	@ApiResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.UPDATE_DRAINING,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: (req) => req.params.id,
		requestMetadata: {
			body: (req: TypedRequest<UpdateMachineDrainingDto>) => ({
				draining: req.body?.draining,
			}),
		},
	})
	async updateDrainingStatus(
		@Param('id', ParseUUIDPipe) id: string,
		@Body({ schema: updateMachineDrainingSchema })
		body: UpdateMachineDrainingDto
	): Promise<void> {
		await this.machineAdministration.updateDrainingStatus(id, body.draining);
	}

	@Delete(':id')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({
		summary: 'Delete machine',
		operationId: 'adminDeleteMachine',
	})
	@ApiParam({
		name: 'id',
		description: 'Machine ID',
		type: String,
	})
	@ApiResponse({
		status: HttpStatus.NO_CONTENT,
	})
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: (req) => req.params.id,
	})
	async delete(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
		return this.machineAdministration.remove(id);
	}
}
