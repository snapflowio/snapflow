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
	Post,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import { EnvVarAccessService } from '../../auth/services/env-var-access.service';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type CreateServiceMountDto,
	createServiceMountSchema,
	type ServiceMountDto,
	type ServiceVolumeDto,
	serviceMountSchema,
	serviceVolumeSchema,
	toServiceMountDto,
	type UpdateServiceMountDto,
	updateServiceMountSchema,
} from '../dto/service-mount.dto';
import { ServiceAccessGuard } from '../guards/service-access.guard';
import { ServiceMountAccessGuard } from '../guards/service-mount-access.guard';
import { ServiceMountService } from '../services/data/service-mount.service';
import { ServiceVolumeService } from '../services/data/service-volume.service';
import type { OpenedServiceMount } from '../types/service-mount.types';

@Controller()
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ServiceMountController {
	constructor(
		private readonly mounts: ServiceMountService,
		private readonly volumes: ServiceVolumeService,
		private readonly envVars: EnvVarAccessService
	) {}

	@Get('services/:serviceId/mounts')
	@ApiOperation({
		summary: 'List the mounts of a service',
		operationId: 'listServiceMounts',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: serviceMountSchema,
		isArray: true,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	async listServiceMounts(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<ServiceMountDto[]> {
		const mounts = await this.mounts.listForService(
			authContext.organizationId,
			serviceId
		);
		const contentReadable = await this.envVars.canRead(authContext);
		return mounts.map((mount) => toServiceMountDto(mount, contentReadable));
	}

	@Get('services/:serviceId/volumes')
	@ApiOperation({
		summary: 'List the volumes of a service',
		description:
			'Names of the volume mounts of the service and of the volumes its deployed Compose file declares.',
		operationId: 'listServiceVolumes',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: serviceVolumeSchema,
		isArray: true,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	async listServiceVolumes(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<ServiceVolumeDto[]> {
		const volumes = await this.volumes.listForService(
			authContext.organizationId,
			serviceId
		);
		return volumes.map(({ name }) => ({ name }));
	}

	@Post('services/:serviceId/mounts')
	@ApiOperation({
		summary: 'Create a mount',
		description:
			'Adds a volume mount (a directory on the service data volume) or a file mount; it applies at the next deploy or reload.',
		operationId: 'createServiceMount',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: serviceMountSchema,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.MOUNT,
		targetIdFromResult: (result: ServiceMountDto) => result.id,
	})
	async createServiceMount(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: createServiceMountSchema }) input: CreateServiceMountDto
	): Promise<ServiceMountDto> {
		return this.present(
			authContext,
			await this.mounts.create(authContext.organizationId, serviceId, input)
		);
	}

	@Patch('mounts/:mountId')
	@ApiOperation({ summary: 'Update a mount', operationId: 'updateMount' })
	@ApiContractResponse({ status: HttpStatus.OK, schema: serviceMountSchema })
	@UseGuards(ServiceMountAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.MOUNT,
		targetIdFromRequest: (request) => request.params.mountId,
	})
	async updateMount(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('mountId') mountId: string,
		@Body({ schema: updateServiceMountSchema }) input: UpdateServiceMountDto
	): Promise<ServiceMountDto> {
		return this.present(
			authContext,
			await this.mounts.update(authContext.organizationId, mountId, input)
		);
	}

	@Delete('mounts/:mountId')
	@ApiOperation({ summary: 'Delete a mount', operationId: 'deleteMount' })
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Mount deleted',
	})
	@UseGuards(ServiceMountAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.MOUNT,
		targetIdFromRequest: (request) => request.params.mountId,
	})
	deleteMount(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('mountId') mountId: string
	): Promise<void> {
		return this.mounts.remove(authContext.organizationId, mountId);
	}

	private async present(
		authContext: OrganizationAuthContext,
		mount: OpenedServiceMount
	): Promise<ServiceMountDto> {
		return toServiceMountDto(mount, await this.envVars.canRead(authContext));
	}
}
