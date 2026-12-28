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
	HttpStatus,
	Param,
	Post,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import {
	type DeploymentDto,
	deploymentSchema,
	toDeploymentDto,
} from '../../deployment/dto/deployment.dto';
import { credentialOrigin } from '../../deployment/utils/deployment-origin.util';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type ServiceDto,
	serviceSchema,
	toServiceDto,
} from '../dto/service.dto';
import {
	type DeployServiceDto,
	deployServiceSchema,
} from '../dto/service-action.dto';
import { ServiceAccessGuard } from '../guards/service-access.guard';
import { ServiceActionService } from '../services/actions/service-action.service';

const auditService = (action: AuditAction) =>
	Audit({
		action,
		targetType: AuditTarget.SERVICE,
		targetIdFromRequest: (request) => request.params.serviceId,
	});

@Controller('services')
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ServiceActionController {
	constructor(private readonly actions: ServiceActionService) {}

	@Post(':serviceId/deploy')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Deploy a service',
		description:
			'Queues a deployment that fetches the source, builds or pulls it and rolls the new version out.',
		operationId: 'deployService',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: deploymentSchema })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['deploy'] })
	@auditService(AuditAction.DEPLOY)
	async deployService(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: deployServiceSchema }) input: DeployServiceDto
	): Promise<DeploymentDto> {
		return toDeploymentDto(
			await this.actions.enqueue(
				authContext.organizationId,
				serviceId,
				DeploymentKind.DEPLOY,
				input,
				credentialOrigin(authContext.credential)
			)
		);
	}

	@Post(':serviceId/redeploy')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Rebuild a service',
		description:
			'Queues a deployment of the last fetched source, with the enabled patches, without fetching it again.',
		operationId: 'redeployService',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: deploymentSchema })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['deploy'] })
	@auditService(AuditAction.REDEPLOY)
	async redeployService(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: deployServiceSchema }) input: DeployServiceDto
	): Promise<DeploymentDto> {
		return toDeploymentDto(
			await this.actions.enqueue(
				authContext.organizationId,
				serviceId,
				DeploymentKind.REDEPLOY,
				input,
				credentialOrigin(authContext.credential)
			)
		);
	}

	@Post(':serviceId/reload')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Reload a service',
		description:
			'Applies the current environment variables, mounts and resources to the deployed image without a deployment.',
		operationId: 'reloadService',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: serviceSchema })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['deploy'] })
	@auditService(AuditAction.RELOAD)
	async reloadService(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<ServiceDto> {
		return toServiceDto(
			await this.actions.reload(authContext.organizationId, serviceId)
		);
	}

	@Post(':serviceId/start')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Start a service',
		description: 'Starts the stopped workloads of every replica.',
		operationId: 'startService',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: serviceSchema })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['deploy'] })
	@auditService(AuditAction.START)
	async startService(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<ServiceDto> {
		return toServiceDto(
			await this.actions.start(authContext.organizationId, serviceId)
		);
	}

	@Post(':serviceId/stop')
	@ApiOperation({
		summary: 'Stop a service',
		description:
			'Stops every workload of the service; their disks are kept so start resumes them.',
		operationId: 'stopService',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: serviceSchema })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ services: ['deploy'] })
	@auditService(AuditAction.STOP)
	async stopService(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<ServiceDto> {
		return toServiceDto(
			await this.actions.stop(authContext.organizationId, serviceId)
		);
	}
}
