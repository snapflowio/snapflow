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
import { SERVICE_PATCH_ROUTE } from '../constants/service-patch.constants';
import {
	type CreateServicePatchDto,
	createServicePatchSchema,
	type ServicePatchDto,
	servicePatchSchema,
	toServicePatchDto,
	type UpdateServicePatchDto,
	updateServicePatchSchema,
} from '../dto/service-patch.dto';
import { ServiceAccessGuard } from '../guards/service-access.guard';
import { ServicePatchAccessGuard } from '../guards/service-patch-access.guard';
import { ServicePatchService } from '../services/configuration/service-patch.service';
import type { OpenedServicePatch } from '../types/service-patch.types';

@Controller()
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ServicePatchController {
	constructor(
		private readonly patches: ServicePatchService,
		private readonly envVars: EnvVarAccessService
	) {}

	@Get(SERVICE_PATCH_ROUTE.COLLECTION)
	@ApiOperation({
		summary: 'List the source patches of a service',
		operationId: 'listServicePatches',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: servicePatchSchema,
		isArray: true,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	async listServicePatches(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<ServicePatchDto[]> {
		const patches = await this.patches.listForService(
			authContext.organizationId,
			serviceId
		);
		const contentReadable = await this.envVars.canRead(authContext);
		return patches.map((patch) => toServicePatchDto(patch, contentReadable));
	}

	@Post(SERVICE_PATCH_ROUTE.COLLECTION)
	@ApiOperation({
		summary: 'Create a source patch',
		description:
			'Adds an enabled patch that creates, replaces or deletes one file of the source before the build; it applies at the next deploy. Previews build without patches.',
		operationId: 'createServicePatch',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: servicePatchSchema,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.PATCH,
		targetIdFromResult: (result: ServicePatchDto) => result.id,
	})
	async createServicePatch(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: createServicePatchSchema }) input: CreateServicePatchDto
	): Promise<ServicePatchDto> {
		return this.present(
			authContext,
			await this.patches.create(authContext.organizationId, serviceId, input)
		);
	}

	@Patch(SERVICE_PATCH_ROUTE.ITEM)
	@ApiOperation({
		summary: 'Update a source patch',
		operationId: 'updatePatch',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: servicePatchSchema })
	@UseGuards(ServicePatchAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.PATCH,
		targetIdFromRequest: (request) => request.params.patchId,
	})
	async updatePatch(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('patchId') patchId: string,
		@Body({ schema: updateServicePatchSchema }) input: UpdateServicePatchDto
	): Promise<ServicePatchDto> {
		return this.present(
			authContext,
			await this.patches.update(authContext.organizationId, patchId, input)
		);
	}

	@Delete(SERVICE_PATCH_ROUTE.ITEM)
	@ApiOperation({
		summary: 'Delete a source patch',
		operationId: 'deletePatch',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Patch deleted',
	})
	@UseGuards(ServicePatchAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.PATCH,
		targetIdFromRequest: (request) => request.params.patchId,
	})
	deletePatch(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('patchId') patchId: string
	): Promise<void> {
		return this.patches.remove(authContext.organizationId, patchId);
	}

	private async present(
		authContext: OrganizationAuthContext,
		patch: OpenedServicePatch
	): Promise<ServicePatchDto> {
		return toServicePatchDto(patch, await this.envVars.canRead(authContext));
	}
}
