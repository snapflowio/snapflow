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
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type DeploymentDto,
	deploymentSchema,
	toDeploymentDto,
} from '../dto/deployment.dto';
import { RollbackAccessGuard } from '../guards/rollback-access.guard';
import { RollbackService } from '../services/rollback.service';
import { credentialOrigin } from '../utils/deployment-origin.util';

@Controller('rollbacks')
@ApiTags(OpenApiTag.DEPLOYMENTS)
@ApiErrorResponse()
export class RollbackController {
	constructor(private readonly rollbacks: RollbackService) {}

	@Post(':rollbackId/rollback')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Roll back to a version',
		description:
			'Queues a rollback deployment that restores the service to this version.',
		operationId: 'rollbackService',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: deploymentSchema })
	@UseGuards(RollbackAccessGuard)
	@RequiredOrganizationPermissions({ deployments: ['rollback'] })
	@Audit({
		action: AuditAction.ROLLBACK,
		targetType: AuditTarget.ROLLBACK,
		targetIdFromRequest: (request) => request.params.rollbackId,
	})
	async rollbackService(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('rollbackId') rollbackId: string
	): Promise<DeploymentDto> {
		return toDeploymentDto(
			await this.rollbacks.rollback(
				authContext.organizationId,
				rollbackId,
				credentialOrigin(authContext.credential)
			)
		);
	}

	@Delete(':rollbackId')
	@ApiOperation({
		summary: 'Delete a rollback',
		description: 'Deletes this version so it can no longer be rolled back to.',
		operationId: 'deleteRollback',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Rollback deleted',
	})
	@UseGuards(RollbackAccessGuard)
	@RequiredOrganizationPermissions({ deployments: ['rollback'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.ROLLBACK,
		targetIdFromRequest: (request) => request.params.rollbackId,
	})
	deleteRollback(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('rollbackId') rollbackId: string
	): Promise<void> {
		return this.rollbacks.remove(authContext.organizationId, rollbackId);
	}
}
