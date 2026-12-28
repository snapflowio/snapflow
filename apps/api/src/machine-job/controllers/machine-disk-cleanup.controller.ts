/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Controller,
	Get,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { MachineAccessGuard } from '../../machine/guards/machine-access.guard';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type LatestMachineDiskCleanupDto,
	latestMachineDiskCleanupSchema,
	type MachineDiskCleanupDto,
	machineDiskCleanupSchema,
} from '../dto/machine-disk-cleanup.dto';
import { MachineDiskCleanupService } from '../services/machine-disk-cleanup.service';

const MACHINE_ID_PARAM = 'machineId';

@Controller(`machines/:${MACHINE_ID_PARAM}/disk-cleanup`)
@UseGuards(MachineAccessGuard)
@ApiTags(OpenApiTag.MACHINES)
export class MachineDiskCleanupController {
	constructor(private readonly cleanups: MachineDiskCleanupService) {}

	@Get()
	@ApiOperation({
		operationId: 'getMachineDiskCleanup',
		summary: 'Get the most recent disk cleanup of a machine',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: latestMachineDiskCleanupSchema,
	})
	@RequiredOrganizationPermissions({ machines: ['read'] })
	latest(
		@Param(MACHINE_ID_PARAM, ParseUUIDPipe) machineId: string
	): Promise<LatestMachineDiskCleanupDto> {
		return this.cleanups.latest(machineId);
	}

	@Post()
	@ApiOperation({
		operationId: 'freeMachineDiskSpace',
		summary: 'Free disk space on a machine',
		description:
			'The machine deletes every cached image, organization build cache and runtime template that no workload uses or the control plane still wants. Workload disks and volumes are never touched. While a cleanup is pending or running, this returns that cleanup instead of starting another.',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: machineDiskCleanupSchema,
	})
	@RequiredOrganizationPermissions({ machines: ['write'] })
	@Audit({
		action: AuditAction.FREE_DISK_SPACE,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: (request) => request.params[MACHINE_ID_PARAM],
	})
	request(
		@Param(MACHINE_ID_PARAM, ParseUUIDPipe) machineId: string
	): Promise<MachineDiskCleanupDto> {
		return this.cleanups.request(machineId);
	}
}
