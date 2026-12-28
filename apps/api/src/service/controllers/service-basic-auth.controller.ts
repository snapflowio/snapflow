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
	type CreateServiceBasicAuthDto,
	createServiceBasicAuthSchema,
	type ServiceBasicAuthDto,
	serviceBasicAuthSchema,
	toServiceBasicAuthDto,
	type UpdateServiceBasicAuthDto,
	updateServiceBasicAuthSchema,
} from '../dto/service-basic-auth.dto';
import { ServiceAccessGuard } from '../guards/service-access.guard';
import { ServiceBasicAuthAccessGuard } from '../guards/service-basic-auth-access.guard';
import { ServiceBasicAuthService } from '../services/configuration/service-basic-auth.service';

@Controller()
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ServiceBasicAuthController {
	constructor(private readonly basicAuths: ServiceBasicAuthService) {}

	@Get('services/:serviceId/basic-auth')
	@ApiOperation({
		summary: 'List the basic auth users of a service',
		operationId: 'listServiceBasicAuth',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: serviceBasicAuthSchema,
		isArray: true,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	async listServiceBasicAuth(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<ServiceBasicAuthDto[]> {
		const rows = await this.basicAuths.listForService(
			authContext.organizationId,
			serviceId
		);
		return rows.map(toServiceBasicAuthDto);
	}

	@Post('services/:serviceId/basic-auth')
	@ApiOperation({
		summary: 'Create a basic auth user',
		description:
			'Adds a basic auth user that every domain of the service asks for; it applies to the running version right away.',
		operationId: 'createServiceBasicAuth',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: serviceBasicAuthSchema,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.BASIC_AUTH,
		targetIdFromResult: (result: ServiceBasicAuthDto) => result.id,
	})
	async createServiceBasicAuth(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: createServiceBasicAuthSchema })
		input: CreateServiceBasicAuthDto
	): Promise<ServiceBasicAuthDto> {
		return toServiceBasicAuthDto(
			await this.basicAuths.create(authContext.organizationId, serviceId, input)
		);
	}

	@Patch('basic-auth/:basicAuthId')
	@ApiOperation({
		summary: 'Update a basic auth user',
		operationId: 'updateBasicAuth',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: serviceBasicAuthSchema,
	})
	@UseGuards(ServiceBasicAuthAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.BASIC_AUTH,
		targetIdFromRequest: (request) => request.params.basicAuthId,
	})
	async updateBasicAuth(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('basicAuthId') basicAuthId: string,
		@Body({ schema: updateServiceBasicAuthSchema })
		input: UpdateServiceBasicAuthDto
	): Promise<ServiceBasicAuthDto> {
		return toServiceBasicAuthDto(
			await this.basicAuths.update(
				authContext.organizationId,
				basicAuthId,
				input
			)
		);
	}

	@Delete('basic-auth/:basicAuthId')
	@ApiOperation({
		summary: 'Delete a basic auth user',
		operationId: 'deleteBasicAuth',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Basic auth user deleted',
	})
	@UseGuards(ServiceBasicAuthAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.BASIC_AUTH,
		targetIdFromRequest: (request) => request.params.basicAuthId,
	})
	deleteBasicAuth(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('basicAuthId') basicAuthId: string
	): Promise<void> {
		return this.basicAuths.remove(authContext.organizationId, basicAuthId);
	}
}
