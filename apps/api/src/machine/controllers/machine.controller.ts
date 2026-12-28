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
	Post,
	Put,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit, TypedRequest } from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { TermsAcceptanceExempt } from '../../legal/decorators/terms-acceptance-exempt.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { SuspendedAccess } from '../../organization/decorators/suspended-access.decorator';
import { OrganizationSuspensionKind } from '../../organization/enums/organization-suspension-kind.enum';
import {
	type MachineDto,
	type MachineListQueryDto,
	machineListQuerySchema,
	machineSchema,
	toMachineDto,
} from '../dto/machine.dto';
import {
	type MachineFullDto,
	type MachineFullPageDto,
	machineFullPageSchema,
	machineFullSchema,
} from '../dto/machine-full.dto';
import {
	type MachineHostSettingsDto,
	machineHostSettingsSchema,
} from '../dto/machine-host-settings.dto';
import {
	type UpdateMachineDrainingDto,
	type UpdateMachineSchedulingDto,
	updateMachineDrainingSchema,
	updateMachineSchedulingSchema,
} from '../dto/machine-lifecycle.dto';
import {
	type MachineTrustDto,
	machineTrustSchema,
} from '../dto/machine-trust.dto';
import { MachineAccessGuard } from '../guards/machine-access.guard';
import { MachineHostSettingsService } from '../services/host-settings/machine-host-settings.service';
import { MachineAdministrationService } from '../services/machine-administration.service';
import { MachineDirectoryService } from '../services/machine-directory.service';
import { MachineTrustService } from '../services/machine-trust.service';

@Controller('machines')
@ApiTags(OpenApiTag.MACHINES)
export class MachineController {
	constructor(
		private readonly machineDirectory: MachineDirectoryService,
		private readonly machineAdministration: MachineAdministrationService,
		private readonly machineTrustService: MachineTrustService,
		private readonly hostSettings: MachineHostSettingsService
	) {}

	@Get(':machineId/trust')
	@ApiOperation({
		summary: 'Get the machine-safe machine qualification and reliability view',
		operationId: 'getMachineTrust',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: machineTrustSchema })
	@UseGuards(MachineAccessGuard)
	@RequiredOrganizationPermissions({ machines: ['read'] })
	getMachineTrust(
		@Param('machineId', ParseUUIDPipe) machineId: string
	): Promise<MachineTrustDto> {
		return this.machineTrustService.getMachineTrust(machineId);
	}

	@Get(':id')
	@ApiOperation({ summary: 'Get machine by ID', operationId: 'getMachineById' })
	@ApiParam({ name: 'id', description: 'Machine ID', type: String })
	@ApiContractResponse({ status: HttpStatus.OK, schema: machineFullSchema })
	@UseGuards(MachineAccessGuard)
	@RequiredOrganizationPermissions({ machines: ['read'] })
	@SuspendedAccess(OrganizationSuspensionKind.SANCTIONS)
	getMachineById(
		@Param('id', ParseUUIDPipe) id: string
	): Promise<MachineFullDto> {
		return this.machineDirectory.findOneFullOrFail(id);
	}

	@Get()
	@ApiOperation({ summary: 'List all machines', operationId: 'listMachines' })
	@ApiContractResponse({ status: HttpStatus.OK, schema: machineFullPageSchema })
	@RequiredOrganizationPermissions({ machines: ['read'] })
	@SuspendedAccess(OrganizationSuspensionKind.SANCTIONS)
	findAll(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: machineListQuerySchema }) query: MachineListQueryDto
	): Promise<MachineFullPageDto> {
		return this.machineDirectory.findAllByOrganization(
			authContext.organizationId,
			query
		);
	}

	@Patch(':id/scheduling')
	@ApiOperation({
		summary: 'Pause or resume the machine',
		description:
			'A paused machine takes no new sandboxes and is not offered to renters; running sandboxes keep running. Resuming restores the listing visibility the host chose. A machine Snapflow paused cannot be resumed here; staffPauseReason says why.',
		operationId: 'updateMachineScheduling',
	})
	@ApiParam({ name: 'id', description: 'Machine ID', type: String })
	@ApiContractResponse({ status: HttpStatus.OK, schema: machineSchema })
	@UseGuards(MachineAccessGuard)
	@RequiredOrganizationPermissions({ machines: ['write'] })
	@Audit({
		action: AuditAction.UPDATE_SCHEDULING,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: (request) => request.params.id,
		requestMetadata: {
			body: (request: TypedRequest<UpdateMachineSchedulingDto>) => ({
				unschedulable: request.body?.unschedulable,
			}),
		},
	})
	async updateSchedulingStatus(
		@Param('id', ParseUUIDPipe) id: string,
		@Body({ schema: updateMachineSchedulingSchema })
		body: UpdateMachineSchedulingDto
	): Promise<MachineDto> {
		return toMachineDto(
			await this.machineAdministration.updateSchedulingStatus(
				id,
				body.unschedulable
			)
		);
	}

	@Patch(':id/draining')
	@TermsAcceptanceExempt(
		({ body }: TypedRequest<UpdateMachineDrainingDto>) =>
			body?.draining === true
	)
	@ApiOperation({
		summary: 'Withdraw the machine or return it to service',
		description:
			'Draining withdraws the machine: it stops being offered to renters and takes no new sandboxes, its sandboxes are stopped and archived so they restore on other machines, and Snapflow takes a final backup of every volume stored on it. It is decommissioned once it is empty and, while it stays online, once every volume has a final backup; retiringVolumes counts the volumes still waiting. Returning it to service clears the withdrawal; the machine resumes with the listing visibility and pause setting the host last chose.',
		operationId: 'updateMachineDraining',
	})
	@ApiParam({ name: 'id', description: 'Machine ID', type: String })
	@ApiContractResponse({ status: HttpStatus.OK, schema: machineSchema })
	@UseGuards(MachineAccessGuard)
	@RequiredOrganizationPermissions({ machines: ['write'] })
	@Audit({
		action: AuditAction.UPDATE_DRAINING,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: (request) => request.params.id,
		requestMetadata: {
			body: (request: TypedRequest<UpdateMachineDrainingDto>) => ({
				draining: request.body?.draining,
			}),
		},
	})
	async updateDrainingStatus(
		@Param('id', ParseUUIDPipe) id: string,
		@Body({ schema: updateMachineDrainingSchema })
		body: UpdateMachineDrainingDto
	): Promise<MachineDto> {
		return toMachineDto(
			body.draining
				? await this.machineAdministration.withdraw(id)
				: await this.machineAdministration.updateDrainingStatus(id, false)
		);
	}

	@Put(':id/host-settings')
	@ApiOperation({
		summary:
			'Set what the machine offers, its maintenance window and its maximum unposted earnings; the machine applies them',
		operationId: 'setMachineHostSettings',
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
			body: (request: TypedRequest<MachineHostSettingsDto>) => ({
				...request.body,
			}),
		},
	})
	async setHostSettings(
		@Param('id', ParseUUIDPipe) id: string,
		@Body({ schema: machineHostSettingsSchema })
		settings: MachineHostSettingsDto
	): Promise<MachineDto> {
		return toMachineDto(await this.hostSettings.set(id, settings));
	}

	@Post(':id/identity/revoke')
	@ApiOperation({
		summary: 'Revoke the machine identity and all active sessions',
		operationId: 'revokeMachineIdentity',
	})
	@ApiParam({ name: 'id', description: 'Machine ID', type: String })
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@UseGuards(MachineAccessGuard)
	@RequiredOrganizationPermissions({ machines: ['delete'] })
	@Audit({
		action: AuditAction.REVOKE_MACHINE_IDENTITY,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: (request) => request.params.id,
	})
	async revokeIdentity(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
		await this.machineAdministration.revokeIdentity(id);
	}

	@Delete(':id')
	@ApiOperation({ summary: 'Delete machine', operationId: 'deleteMachine' })
	@ApiParam({ name: 'id', description: 'Machine ID', type: String })
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description: 'Volumes are still stored on the machine; decommission it',
	})
	@UseGuards(MachineAccessGuard)
	@RequiredOrganizationPermissions({ machines: ['delete'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: (request) => request.params.id,
	})
	async delete(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
		await this.machineAdministration.remove(id);
	}
}
