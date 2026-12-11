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
	Patch,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Audit } from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type UpdateVolumeDto,
	updateVolumeSchema,
} from '../dto/update-volume.dto';
import {
	type ListVolumesQueryDto,
	listVolumesQuerySchema,
	toVolumeDto,
	type VolumeDto,
	type VolumePageDto,
	volumePageSchema,
	volumeSchema,
} from '../dto/volume.dto';
import { VolumeAccessGuard } from '../guards/volume-access.guard';
import { VolumeService } from '../services/volume.service';
import { VolumeOperationService } from '../services/volume-operation.service';
import { VolumeProvisioningService } from '../services/volume-provisioning.service';

@Controller('volumes')
@ApiTags(OpenApiTag.VOLUMES)
@ApiErrorResponse()
export class VolumeController {
	constructor(
		private readonly volumeService: VolumeService,
		private readonly volumeProvisioning: VolumeProvisioningService,
		private readonly volumeOperations: VolumeOperationService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List all volumes',
		description: 'Lists the volumes of the organization, one page at a time.',
		operationId: 'listVolumes',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Page of volumes',
		schema: volumePageSchema,
	})
	@RequiredOrganizationPermissions({ volumes: ['read'] })
	async listVolumes(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listVolumesQuerySchema }) query: ListVolumesQueryDto
	): Promise<VolumePageDto> {
		const page = await this.volumeService.findAll(
			authContext.organizationId,
			query.includeDeleted,
			query.limit,
			query.cursor
		);
		return { ...page, items: page.items.map(toVolumeDto) };
	}

	@Get(':volumeId')
	@ApiOperation({
		summary: 'Get volume details',
		description: 'Returns the volume with its current state.',
		operationId: 'getVolume',
	})
	@ApiParam({
		name: 'volumeId',
		description: 'ID of the volume',
		type: 'string',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Volume details',
		schema: volumeSchema,
	})
	@UseGuards(VolumeAccessGuard)
	@RequiredOrganizationPermissions({ volumes: ['read'] })
	async getVolume(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('volumeId') volumeId: string
	): Promise<VolumeDto> {
		const volume = await this.volumeService.findOne(
			authContext.organizationId,
			volumeId
		);
		return toVolumeDto(volume);
	}

	@Patch(':volumeId')
	@ApiOperation({
		summary: 'Update a persistent volume',
		description:
			'Grows a persistent volume that no sandbox has mounted, or turns its scheduled backups on or off. Volumes can only grow.',
		operationId: 'updateVolume',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: volumeSchema })
	@UseGuards(VolumeAccessGuard)
	@RequiredOrganizationPermissions({ volumes: ['write'] })
	async updateVolume(
		@Param('volumeId') volumeId: string,
		@Body({ schema: updateVolumeSchema }) request: UpdateVolumeDto
	): Promise<VolumeDto> {
		return toVolumeDto(await this.volumeOperations.update(volumeId, request));
	}

	@Delete(':volumeId')
	@ApiOperation({
		summary: 'Delete volume',
		description: 'Deletes the volume and its data.',
		operationId: 'deleteVolume',
	})
	@ApiParam({
		name: 'volumeId',
		description: 'ID of the volume',
		type: 'string',
	})
	@ApiResponse({
		status: HttpStatus.OK,
		description: 'Volume has been marked for deletion',
	})
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description: 'Volume is in use by one or more sandboxes',
	})
	@UseGuards(VolumeAccessGuard)
	@RequiredOrganizationPermissions({ volumes: ['delete'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.VOLUME,
		targetIdFromRequest: (req) => req.params.volumeId,
	})
	async deleteVolume(@Param('volumeId') volumeId: string): Promise<void> {
		return this.volumeProvisioning.delete(volumeId);
	}

	@Get('by-name/:name')
	@ApiOperation({
		summary: 'Get volume details by name',
		description: 'Returns the volume with the given name.',
		operationId: 'getVolumeByName',
	})
	@ApiParam({
		name: 'name',
		description: 'Name of the volume',
		type: 'string',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Volume details',
		schema: volumeSchema,
	})
	@UseGuards(VolumeAccessGuard)
	@RequiredOrganizationPermissions({ volumes: ['read'] })
	async getVolumeByName(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('name') name: string
	): Promise<VolumeDto> {
		const volume = await this.volumeService.findByName(
			authContext.organizationId,
			name
		);
		return toVolumeDto(volume);
	}
}
