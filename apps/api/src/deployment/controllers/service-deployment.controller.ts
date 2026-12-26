/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Controller,
	Delete,
	Get,
	HttpStatus,
	Param,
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
import { ServiceAccessGuard } from '../../service/guards/service-access.guard';
import {
	type RollbackListDto,
	rollbackListSchema,
	toRollbackDto,
} from '../dto/rollback.dto';
import { DeploymentService } from '../services/deployment.service';
import { RollbackService } from '../services/rollback.service';

@Controller('services')
@ApiTags(OpenApiTag.DEPLOYMENTS)
@ApiErrorResponse()
export class ServiceDeploymentController {
	constructor(
		private readonly deployments: DeploymentService,
		private readonly rollbacks: RollbackService
	) {}

	@Delete(':serviceId/deployments')
	@ApiOperation({
		summary: 'Clear the deployments of a service',
		description:
			'Deletes the finished deployments of the service and their logs. Queued and running deployments and the rollbacks are kept.',
		operationId: 'clearServiceDeployments',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Deployments cleared',
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ deployments: ['cancel'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.SERVICE,
		targetIdFromRequest: (request) => request.params.serviceId,
	})
	clearServiceDeployments(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<void> {
		return this.deployments.clearService(authContext.organizationId, serviceId);
	}

	@Get(':serviceId/rollbacks')
	@ApiOperation({
		summary: 'List the rollbacks of a service',
		description:
			'Lists the versions of the service that can be rolled back to, newest first.',
		operationId: 'listServiceRollbacks',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: rollbackListSchema })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ deployments: ['read'] })
	async listServiceRollbacks(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<RollbackListDto> {
		const { rollbacks, liveVersionId } = await this.rollbacks.listByService(
			authContext.organizationId,
			serviceId
		);
		return {
			items: rollbacks.map((rollback) =>
				toRollbackDto(serviceId, rollback, liveVersionId)
			),
		};
	}
}
