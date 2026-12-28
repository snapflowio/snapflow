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
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { credentialOrigin } from '../../deployment/utils/deployment-origin.util';
import { EnvironmentAccessGuard } from '../../environment/guards/environment-access.guard';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { MemberAccessService } from '../../organization/services/member-access.service';
import {
	type BulkServiceActionDto,
	type BulkServiceActionResultDto,
	bulkServiceActionResultSchema,
	bulkServiceActionSchema,
} from '../dto/service-bulk.dto';
import {
	ServiceBulkActionService,
	type ServiceSelection,
} from '../services/actions/service-bulk-action.service';

const auditServices = (action: AuditAction) =>
	Audit({
		action,
		targetType: AuditTarget.ENVIRONMENT,
		targetIdFromRequest: (request) => request.params.environmentId,
		requestMetadata: {
			body: ({ body }: TypedRequest<BulkServiceActionDto>) => ({
				serviceIds: body?.serviceIds,
			}),
		},
	});

@Controller('environments')
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class EnvironmentServiceController {
	constructor(
		private readonly bulk: ServiceBulkActionService,
		private readonly memberAccess: MemberAccessService
	) {}

	@Post(':environmentId/services/deploy')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Deploy services of an environment',
		description:
			'Queues a deployment of every given service. A service that cannot be deployed does not stop the rest.',
		operationId: 'deployEnvironmentServices',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: bulkServiceActionResultSchema,
	})
	@UseGuards(EnvironmentAccessGuard)
	@RequiredOrganizationPermissions({ services: ['deploy'] })
	@auditServices(AuditAction.DEPLOY)
	async deployServices(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('environmentId') environmentId: string,
		@Body({ schema: bulkServiceActionSchema }) input: BulkServiceActionDto
	): Promise<BulkServiceActionResultDto> {
		return this.bulk.deploy(
			await this.selection(authContext, environmentId, input),
			credentialOrigin(authContext.credential)
		);
	}

	@Post(':environmentId/services/start')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Start services of an environment',
		description:
			'Starts the stopped workloads of every given service, one service after the other. A service that fails does not stop the rest.',
		operationId: 'startEnvironmentServices',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: bulkServiceActionResultSchema,
	})
	@UseGuards(EnvironmentAccessGuard)
	@RequiredOrganizationPermissions({ services: ['deploy'] })
	@auditServices(AuditAction.START)
	async startServices(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('environmentId') environmentId: string,
		@Body({ schema: bulkServiceActionSchema }) input: BulkServiceActionDto
	): Promise<BulkServiceActionResultDto> {
		return this.bulk.start(
			await this.selection(authContext, environmentId, input)
		);
	}

	@Post(':environmentId/services/stop')
	@ApiOperation({
		summary: 'Stop services of an environment',
		description:
			'Stops every workload of every given service, one service after the other. A service that fails does not stop the rest.',
		operationId: 'stopEnvironmentServices',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: bulkServiceActionResultSchema,
	})
	@UseGuards(EnvironmentAccessGuard)
	@RequiredOrganizationPermissions({ services: ['deploy'] })
	@auditServices(AuditAction.STOP)
	async stopServices(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('environmentId') environmentId: string,
		@Body({ schema: bulkServiceActionSchema }) input: BulkServiceActionDto
	): Promise<BulkServiceActionResultDto> {
		return this.bulk.stop(
			await this.selection(authContext, environmentId, input)
		);
	}

	private async selection(
		authContext: OrganizationAuthContext,
		environmentId: string,
		{ serviceIds }: BulkServiceActionDto
	): Promise<ServiceSelection> {
		return {
			organizationId: authContext.organizationId,
			environmentId,
			serviceIds,
			scopedServiceIds: await this.memberAccess.scopedServiceIds(authContext),
		};
	}
}
