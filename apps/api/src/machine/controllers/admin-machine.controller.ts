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
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Patch,
	Put,
	Query,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	type CursorPageQuery,
	cursorPageQuerySchema,
} from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { Audit, TypedRequest } from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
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
	type PauseMachineDto,
	pauseMachineSchema,
	type UpdateMachineDrainingDto,
	updateMachineDrainingSchema,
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

	@Put(':id/pause')
	@ApiOperation({
		summary:
			'Pause the machine until an administrator lifts the pause; the host sees the reason and cannot resume the machine',
		operationId: 'adminPauseMachine',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.UPDATE_SCHEDULING,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: (req) => req.params.id,
		requestMetadata: {
			body: (req: TypedRequest<PauseMachineDto>) => ({
				unschedulable: true,
				reason: req.body?.reason,
			}),
		},
	})
	pause(
		@Param('id', ParseUUIDPipe) id: string,
		@Body({ schema: pauseMachineSchema }) body: PauseMachineDto
	): Promise<void> {
		return this.machineAdministration.pauseByStaff(id, body.reason);
	}

	@Delete(':id/pause')
	@ApiOperation({
		summary:
			'Lift the pause an administrator placed; a machine its host also paused stays paused until the host resumes it',
		operationId: 'adminLiftMachinePause',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.UPDATE_SCHEDULING,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: (req) => req.params.id,
		requestMetadata: { body: () => ({ unschedulable: false }) },
	})
	liftPause(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
		return this.machineAdministration.liftStaffPause(id);
	}

	@Patch(':id/draining')
	@ApiOperation({
		summary: 'Drain a machine or return it to service',
		operationId: 'adminUpdateMachineDraining',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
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
	@ApiOperation({
		summary: 'Delete machine',
		operationId: 'adminDeleteMachine',
	})
	@ApiParam({
		name: 'id',
		description: 'Machine ID',
		type: String,
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: (req) => req.params.id,
	})
	async delete(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
		return this.machineAdministration.remove(id);
	}
}
