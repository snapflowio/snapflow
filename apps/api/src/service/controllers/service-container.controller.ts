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
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type RestartServiceContainerDto,
	restartServiceContainerSchema,
	type ServiceContainersDto,
	serviceContainersSchema,
} from '../dto/service-container.dto';
import { ServiceAccessGuard } from '../guards/service-access.guard';
import { ServiceContainerService } from '../services/runtime/service-container.service';

@Controller('services')
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ServiceContainerController {
	constructor(private readonly containers: ServiceContainerService) {}

	@Get(':serviceId/containers')
	@ApiOperation({
		summary: 'List service containers',
		description:
			'Returns the state of every container of every replica of the service.',
		operationId: 'listServiceContainers',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: serviceContainersSchema,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	listServiceContainers(
		@Param('serviceId') serviceId: string
	): Promise<ServiceContainersDto> {
		return this.containers.list(serviceId);
	}

	@Post(':serviceId/containers/:container/restart')
	@ApiOperation({
		summary: 'Restart a service container',
		description:
			'Stops the container of one running replica with its stop signal and grace period, then starts it again. Answers when the machine has restarted it, and fails with the reason when it could not.',
		operationId: 'restartServiceContainer',
	})
	@ApiEmptyResponse({ status: HttpStatus.ACCEPTED })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['deploy'] })
	@Audit({
		action: AuditAction.RESTART,
		targetType: AuditTarget.SERVICE,
		targetIdFromRequest: (request) => request.params.serviceId,
	})
	restartServiceContainer(
		@Param('serviceId') serviceId: string,
		@Param('container') container: string,
		@Body({ schema: restartServiceContainerSchema })
		{ workloadId }: RestartServiceContainerDto
	): Promise<void> {
		return this.containers.restart(serviceId, workloadId, container);
	}
}
