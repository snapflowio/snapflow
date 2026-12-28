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
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type CreateServiceRedirectDto,
	createServiceRedirectSchema,
	type ServiceRedirectDto,
	serviceRedirectSchema,
	toServiceRedirectDto,
	type UpdateServiceRedirectDto,
	updateServiceRedirectSchema,
} from '../dto/service-redirect.dto';
import { ServiceAccessGuard } from '../guards/service-access.guard';
import { ServiceRedirectAccessGuard } from '../guards/service-redirect-access.guard';
import { ServiceRedirectService } from '../services/configuration/service-redirect.service';

@Controller()
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ServiceRedirectController {
	constructor(private readonly redirects: ServiceRedirectService) {}

	@Get('services/:serviceId/redirects')
	@ApiOperation({
		summary: 'List the redirects of a service',
		operationId: 'listServiceRedirects',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: serviceRedirectSchema,
		isArray: true,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	async listServiceRedirects(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<ServiceRedirectDto[]> {
		const rows = await this.redirects.listForService(
			authContext.organizationId,
			serviceId
		);
		return rows.map(toServiceRedirectDto);
	}

	@Post('services/:serviceId/redirects')
	@ApiOperation({
		summary: 'Create a redirect',
		description:
			'Adds a regex redirect to every domain of the service; it applies to the running version right away.',
		operationId: 'createServiceRedirect',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: serviceRedirectSchema,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.REDIRECT,
		targetIdFromResult: (result: ServiceRedirectDto) => result.id,
	})
	async createServiceRedirect(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: createServiceRedirectSchema })
		input: CreateServiceRedirectDto
	): Promise<ServiceRedirectDto> {
		return toServiceRedirectDto(
			await this.redirects.create(authContext.organizationId, serviceId, input)
		);
	}

	@Patch('redirects/:redirectId')
	@ApiOperation({ summary: 'Update a redirect', operationId: 'updateRedirect' })
	@ApiContractResponse({ status: HttpStatus.OK, schema: serviceRedirectSchema })
	@UseGuards(ServiceRedirectAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.REDIRECT,
		targetIdFromRequest: (request) => request.params.redirectId,
	})
	async updateRedirect(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('redirectId') redirectId: string,
		@Body({ schema: updateServiceRedirectSchema })
		input: UpdateServiceRedirectDto
	): Promise<ServiceRedirectDto> {
		return toServiceRedirectDto(
			await this.redirects.update(authContext.organizationId, redirectId, input)
		);
	}

	@Delete('redirects/:redirectId')
	@ApiOperation({ summary: 'Delete a redirect', operationId: 'deleteRedirect' })
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Redirect deleted',
	})
	@UseGuards(ServiceRedirectAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.REDIRECT,
		targetIdFromRequest: (request) => request.params.redirectId,
	})
	deleteRedirect(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('redirectId') redirectId: string
	): Promise<void> {
		return this.redirects.remove(authContext.organizationId, redirectId);
	}
}
