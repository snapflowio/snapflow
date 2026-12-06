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
	Patch,
	Post,
	Query,
} from '@nestjs/common';
import {
	ApiBearerAuth,
	ApiOperation,
	ApiParam,
	ApiResponse,
	ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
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
import {
	type OrganizationSuspensionDto,
	organizationSuspensionSchema,
} from '../../organization/dto/organization-suspension.dto';
import { OrganizationLimitsService } from '../../organization/services/organization-limits.service';
import { OrganizationQuotaService } from '../../organization/services/organization-quota.service';
import { OrganizationSuspensionService } from '../../organization/services/organization-suspension.service';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	type AdminOrganizationDto,
	type AdminOrganizationListQueryDto,
	type AdminOrganizationPageDto,
	adminOrganizationListQuerySchema,
	adminOrganizationPageSchema,
	adminOrganizationSchema,
} from '../dto/admin-organization.dto';
import { AdminOrganizationService } from '../services/admin-organization.service';

const ORGANIZATION_ID_PARAM = {
	name: 'organizationId',
	description: 'Organization ID',
} as const;

const ORGANIZATION_TARGET = {
	targetType: AuditTarget.ORGANIZATION,
	targetIdFromRequest: (request: Request) => request.params.organizationId,
} as const;

const quotaAuditBody = (request: TypedRequest<UpdateOrganizationQuotaDto>) => ({
	totalCpuQuota: request.body?.totalCpuQuota,
	totalMemoryQuota: request.body?.totalMemoryQuota,
	totalDiskQuota: request.body?.totalDiskQuota,
	totalGpuQuota: request.body?.totalGpuQuota,
	allowedGpuTypes: request.body?.allowedGpuTypes,
	maxCpuPerSandbox: request.body?.maxCpuPerSandbox,
	maxMemoryPerSandbox: request.body?.maxMemoryPerSandbox,
	maxDiskPerSandbox: request.body?.maxDiskPerSandbox,
	maxDiskPerNonEphemeralSandbox: request.body?.maxDiskPerNonEphemeralSandbox,
	maxCpuPerGpuSandbox: request.body?.maxCpuPerGpuSandbox,
	maxMemoryPerGpuSandbox: request.body?.maxMemoryPerGpuSandbox,
	maxDiskPerGpuSandbox: request.body?.maxDiskPerGpuSandbox,
});

@Controller('admin/organizations')
@ApiTags(OpenApiTag.ADMIN)
@ApiBearerAuth()
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminOrganizationController {
	constructor(
		private readonly organizations: AdminOrganizationService,
		private readonly limits: OrganizationLimitsService,
		private readonly quotas: OrganizationQuotaService,
		private readonly suspensions: OrganizationSuspensionService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List and search organizations',
		operationId: 'adminListOrganizations',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: adminOrganizationPageSchema,
	})
	list(
		@Query({ schema: adminOrganizationListQuerySchema })
		query: AdminOrganizationListQueryDto
	): Promise<AdminOrganizationPageDto> {
		return this.organizations.list(query);
	}

	@Get(':organizationId')
	@ApiOperation({
		summary: 'Get an organization',
		operationId: 'adminGetOrganization',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: adminOrganizationSchema,
	})
	get(
		@Param('organizationId') organizationId: string
	): Promise<AdminOrganizationDto> {
		return this.organizations.get(organizationId);
	}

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
		@Param('organizationId') organizationId: string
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
		@Param('organizationId') organizationId: string,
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
		@Param('organizationId') organizationId: string
	): Promise<OrganizationQuotaDto[]> {
		return this.quotas.listCustom(organizationId);
	}

	@Post(':organizationId/quota')
	@HttpCode(HttpStatus.CREATED)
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
		@Param('organizationId') organizationId: string,
		@Body({ schema: createOrganizationQuotaSchema })
		createDto: CreateOrganizationQuotaDto
	): Promise<OrganizationQuotaDto> {
		return this.quotas.create(organizationId, createDto);
	}

	@Patch(':organizationId/quota')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({
		summary: 'Update a quota of an organization',
		operationId: 'adminUpdateOrganizationQuota',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.UPDATE_ORGANIZATION_QUOTA,
		...ORGANIZATION_TARGET,
		requestMetadata: { body: quotaAuditBody },
	})
	async updateQuota(
		@Param('organizationId') organizationId: string,
		@Body({ schema: updateOrganizationQuotaSchema })
		updateDto: UpdateOrganizationQuotaDto
	): Promise<void> {
		await this.quotas.update(organizationId, updateDto);
	}

	@Delete(':organizationId/quota')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({
		summary: 'Delete the quota of an organization',
		operationId: 'adminDeleteOrganizationQuota',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.DELETE_ORGANIZATION_QUOTA,
		...ORGANIZATION_TARGET,
	})
	async deleteQuota(
		@Param('organizationId') organizationId: string
	): Promise<void> {
		await this.quotas.delete(organizationId);
	}

	@Post(':organizationId/suspend')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({
		summary: 'Suspend an organization',
		operationId: 'adminSuspendOrganization',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.SUSPEND,
		...ORGANIZATION_TARGET,
		requestMetadata: {
			body: (request: TypedRequest<OrganizationSuspensionDto>) => ({
				...request.body,
			}),
		},
	})
	async suspend(
		@Param('organizationId') organizationId: string,
		@Body({ schema: organizationSuspensionSchema })
		suspension: OrganizationSuspensionDto
	): Promise<void> {
		await this.suspensions.suspend(organizationId, suspension);
	}

	@Post(':organizationId/unsuspend')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({
		summary: 'Lift the suspension of an organization',
		operationId: 'adminUnsuspendOrganization',
	})
	@ApiParam(ORGANIZATION_ID_PARAM)
	@ApiResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({ action: AuditAction.UNSUSPEND, ...ORGANIZATION_TARGET })
	async unsuspend(
		@Param('organizationId') organizationId: string
	): Promise<void> {
		await this.suspensions.unsuspend(organizationId);
	}
}
