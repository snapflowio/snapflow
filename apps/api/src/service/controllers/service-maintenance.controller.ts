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
	Get,
	HttpStatus,
	Param,
	Patch,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type SaveServiceMaintenanceDto,
	type ServiceMaintenanceDto,
	saveServiceMaintenanceSchema,
	serviceMaintenanceSchema,
	toServiceMaintenanceDto,
} from '../dto/service-maintenance.dto';
import { ServiceAccessGuard } from '../guards/service-access.guard';
import { ServiceMaintenanceService } from '../services/configuration/service-maintenance.service';

@Controller('services/:serviceId/maintenance')
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
@UseGuards(ServiceAccessGuard)
export class ServiceMaintenanceController {
	constructor(private readonly maintenance: ServiceMaintenanceService) {}

	@Get()
	@ApiOperation({
		summary: 'Get the maintenance page of a service',
		operationId: 'getServiceMaintenance',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: serviceMaintenanceSchema,
	})
	@RequiredOrganizationPermissions({ domains: ['read'] })
	async getServiceMaintenance(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<ServiceMaintenanceDto> {
		return toServiceMaintenanceDto(
			await this.maintenance.find(authContext.organizationId, serviceId)
		);
	}

	@Patch()
	@ApiOperation({
		summary: 'Save the maintenance page of a service',
		description:
			'Turns the maintenance page on or off for every domain of the service, changes its HTML, or both; a field left out keeps its value. It applies right away, without a deploy, and also while the service is stopped.',
		operationId: 'saveServiceMaintenance',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: serviceMaintenanceSchema,
	})
	@RequiredOrganizationPermissions({ domains: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.MAINTENANCE_PAGE,
		targetIdFromRequest: (request) => request.params.serviceId,
	})
	async saveServiceMaintenance(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: saveServiceMaintenanceSchema })
		input: SaveServiceMaintenanceDto
	): Promise<ServiceMaintenanceDto> {
		return toServiceMaintenanceDto(
			await this.maintenance.save(authContext.organizationId, serviceId, input)
		);
	}
}
