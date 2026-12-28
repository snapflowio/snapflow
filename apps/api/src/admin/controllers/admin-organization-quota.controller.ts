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
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import {
	type OrganizationLimitsDto,
	organizationLimitsSchema,
	toOrganizationLimitsDto,
	type UpdateOrganizationLimitsDto,
	updateOrganizationLimitsSchema,
} from '../../organization/dto/organization-limits.dto';
import {
	type CreateOrganizationQuotaDto,
	createOrganizationQuotaSchema,
	type OrganizationQuotaDto,
	organizationQuotaSchema,
	type UpdateOrganizationQuotaDto,
	updateOrganizationQuotaSchema,
} from '../../organization/dto/organization-quota.dto';
import { OrganizationLimitsService } from '../../organization/services/organization-limits.service';
import { OrganizationQuotaService } from '../../organization/services/organization-quota.service';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	ORGANIZATION_ID_PARAM,
	ORGANIZATION_TARGET,
} from '../constants/admin-organization.constants';

const quotaAuditBody = (request: TypedRequest<UpdateOrganizationQuotaDto>) => ({
	totalCpuQuota: request.body?.totalCpuQuota,
	totalMemoryQuota: request.body?.totalMemoryQuota,
	totalDiskQuota: request.body?.totalDiskQuota,
	totalGpuQuota: request.body?.totalGpuQuota,
	allowedGpuTypes: request.body?.allowedGpuTypes,
	maxCpuPerWorkload: request.body?.maxCpuPerWorkload,
	maxMemoryPerWorkload: request.body?.maxMemoryPerWorkload,
	maxDiskPerWorkload: request.body?.maxDiskPerWorkload,
	maxDiskPerNonEphemeralWorkload: request.body?.maxDiskPerNonEphemeralWorkload,
	maxCpuPerGpuWorkload: request.body?.maxCpuPerGpuWorkload,
	maxMemoryPerGpuWorkload: request.body?.maxMemoryPerGpuWorkload,
	maxDiskPerGpuWorkload: request.body?.maxDiskPerGpuWorkload,
});

@Controller('admin/organizations')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminOrganizationQuotaController {
	constructor(
		private readonly limits: OrganizationLimitsService,
		private readonly quotas: OrganizationQuotaService
	) {}

	@Get(':organizationId/limits')
	@ApiOperation({
		summary: 'Get the limits of an organization',
		operationId: 'adminGetOrganizationLimits',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: organizationLimitsSchema,
	})
	async getLimits(
		@Param('organizationId', ParseUUIDPipe) organizationId: string
	): Promise<OrganizationLimitsDto> {
		return toOrganizationLimitsDto(await this.limits.get(organizationId));
	}

	@Patch(':organizationId/limits')
	@ApiOperation({
		summary: 'Update the limits of an organization',
		operationId: 'adminUpdateOrganizationLimits',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: organizationLimitsSchema,
	})
	@Audit({
		action: AuditAction.UPDATE_QUOTA,
		...ORGANIZATION_TARGET,
		requestMetadata: {
			body: (request: TypedRequest<UpdateOrganizationLimitsDto>) => ({
				...request.body,
			}),
		},
	})
	async updateLimits(
		@Param('organizationId', ParseUUIDPipe) organizationId: string,
		@Body({ schema: updateOrganizationLimitsSchema })
		changes: UpdateOrganizationLimitsDto
	): Promise<OrganizationLimitsDto> {
		return toOrganizationLimitsDto(
			await this.limits.update(organizationId, changes)
		);
	}

	@Get(':organizationId/quota')
	@ApiOperation({
		summary: 'List the quotas of an organization',
		operationId: 'adminListOrganizationQuotas',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: organizationQuotaSchema,
		isArray: true,
	})
	listQuotas(
		@Param('organizationId', ParseUUIDPipe) organizationId: string
	): Promise<OrganizationQuotaDto[]> {
		return this.quotas.listCustom(organizationId);
	}

	@Post(':organizationId/quota')
	@ApiOperation({
		summary: 'Create a quota for an organization',
		operationId: 'adminCreateOrganizationQuota',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: organizationQuotaSchema,
	})
	@Audit({
		action: AuditAction.CREATE_ORGANIZATION_QUOTA,
		...ORGANIZATION_TARGET,
		requestMetadata: {
			body: (request: TypedRequest<CreateOrganizationQuotaDto>) =>
				quotaAuditBody(request),
		},
	})
	createQuota(
		@Param('organizationId', ParseUUIDPipe) organizationId: string,
		@Body({ schema: createOrganizationQuotaSchema })
		createDto: CreateOrganizationQuotaDto
	): Promise<OrganizationQuotaDto> {
		return this.quotas.create(organizationId, createDto);
	}

	@Patch(':organizationId/quota')
	@ApiOperation({
		summary: 'Update a quota of an organization',
		operationId: 'adminUpdateOrganizationQuota',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.UPDATE_ORGANIZATION_QUOTA,
		...ORGANIZATION_TARGET,
		requestMetadata: { body: quotaAuditBody },
	})
	async updateQuota(
		@Param('organizationId', ParseUUIDPipe) organizationId: string,
		@Body({ schema: updateOrganizationQuotaSchema })
		updateDto: UpdateOrganizationQuotaDto
	): Promise<void> {
		await this.quotas.update(organizationId, updateDto);
	}

	@Delete(':organizationId/quota')
	@ApiOperation({
		summary: 'Delete the quota of an organization',
		operationId: 'adminDeleteOrganizationQuota',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.DELETE_ORGANIZATION_QUOTA,
		...ORGANIZATION_TARGET,
	})
	async deleteQuota(
		@Param('organizationId', ParseUUIDPipe) organizationId: string
	): Promise<void> {
		await this.quotas.delete(organizationId);
	}
}
