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
	type CreateServicePortDto,
	createServicePortSchema,
	type ServicePortDto,
	servicePortSchema,
	toServicePortDto,
	type UpdateServicePortDto,
	updateServicePortSchema,
} from '../dto/service-port.dto';
import { ServiceAccessGuard } from '../guards/service-access.guard';
import { ServicePortAccessGuard } from '../guards/service-port-access.guard';
import { ServicePortService } from '../services/configuration/service-port.service';

@Controller()
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ServicePortController {
	constructor(private readonly ports: ServicePortService) {}

	@Get('services/:serviceId/ports')
	@ApiOperation({
		summary: 'List the ports of a service',
		operationId: 'listServicePorts',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: servicePortSchema,
		isArray: true,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	async listServicePorts(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<ServicePortDto[]> {
		const rows = await this.ports.listForService(
			authContext.organizationId,
			serviceId
		);
		return rows.map(toServicePortDto);
	}

	@Post('services/:serviceId/ports')
	@ApiOperation({
		summary: 'Create a port',
		description:
			'Reserves a public TCP or UDP port on the Snapflow edge and routes it to the service; it applies to the running version right away.',
		operationId: 'createServicePort',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: servicePortSchema,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.PORT,
		targetIdFromResult: (result: ServicePortDto) => result.id,
	})
	async createServicePort(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: createServicePortSchema }) input: CreateServicePortDto
	): Promise<ServicePortDto> {
		return toServicePortDto(
			await this.ports.create(authContext.organizationId, serviceId, input)
		);
	}

	@Patch('ports/:portId')
	@ApiOperation({ summary: 'Update a port', operationId: 'updatePort' })
	@ApiContractResponse({ status: HttpStatus.OK, schema: servicePortSchema })
	@UseGuards(ServicePortAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.PORT,
		targetIdFromRequest: (request) => request.params.portId,
	})
	async updatePort(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('portId') portId: string,
		@Body({ schema: updateServicePortSchema }) input: UpdateServicePortDto
	): Promise<ServicePortDto> {
		return toServicePortDto(
			await this.ports.update(authContext.organizationId, portId, input)
		);
	}

	@Delete('ports/:portId')
	@ApiOperation({ summary: 'Delete a port', operationId: 'deletePort' })
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Port deleted',
	})
	@UseGuards(ServicePortAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.PORT,
		targetIdFromRequest: (request) => request.params.portId,
	})
	deletePort(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('portId') portId: string
	): Promise<void> {
		return this.ports.remove(authContext.organizationId, portId);
	}
}
