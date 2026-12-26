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
	Post,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import {
	type LogQuery,
	logQuerySchema,
} from '@snapflow/schemas/log/schemas/log-query.schema';
import { Audit } from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { type LogLinesDto, logLinesSchema } from '../../log/dto/log-line.dto';
import { LogReaderService } from '../../log/services/log-reader.service';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { MemberAccessService } from '../../organization/services/member-access.service';
import {
	type DeploymentDto,
	type DeploymentListItemDto,
	type DeploymentPageDto,
	type DeploymentQueueDto,
	deploymentListItemSchema,
	deploymentPageSchema,
	deploymentQueueSchema,
	deploymentSchema,
	type ListDeploymentsQueryDto,
	listDeploymentsQuerySchema,
	toDeploymentDto,
	toDeploymentListItemDto,
} from '../dto/deployment.dto';
import { DeploymentAccessGuard } from '../guards/deployment-access.guard';
import { DeploymentService } from '../services/deployment.service';

@Controller('deployments')
@ApiTags(OpenApiTag.DEPLOYMENTS)
@ApiErrorResponse()
export class DeploymentController {
	constructor(
		private readonly deployments: DeploymentService,
		private readonly logs: LogReaderService,
		private readonly memberAccess: MemberAccessService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List deployments',
		description:
			'Lists the deployments of the organization, newest first, optionally of one service, environment or project, kind or status.',
		operationId: 'listDeployments',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: deploymentPageSchema })
	@RequiredOrganizationPermissions({ deployments: ['read'] })
	async listDeployments(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listDeploymentsQuerySchema })
		query: ListDeploymentsQueryDto
	): Promise<DeploymentPageDto> {
		const page = await this.deployments.list(
			authContext.organizationId,
			query,
			await this.memberAccess.scopedServiceIds(authContext)
		);
		return { ...page, items: page.items.map(toDeploymentListItemDto) };
	}

	@Get('queue')
	@ApiOperation({
		summary: 'List the deployment queue',
		description:
			'Lists the queued and running deployments of the organization, newest first, with the service each one deploys.',
		operationId: 'listDeploymentQueue',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: deploymentQueueSchema })
	@RequiredOrganizationPermissions({ deployments: ['read'] })
	async listDeploymentQueue(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<DeploymentQueueDto> {
		const entries = await this.deployments.queue(
			authContext.organizationId,
			await this.memberAccess.scopedServiceIds(authContext)
		);
		return { items: entries.map(toDeploymentListItemDto) };
	}

	@Get(':deploymentId')
	@ApiOperation({ summary: 'Get a deployment', operationId: 'getDeployment' })
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: deploymentListItemSchema,
	})
	@UseGuards(DeploymentAccessGuard)
	@RequiredOrganizationPermissions({ deployments: ['read'] })
	async getDeployment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('deploymentId') deploymentId: string
	): Promise<DeploymentListItemDto> {
		return toDeploymentListItemDto(
			await this.deployments.findOne(authContext.organizationId, deploymentId)
		);
	}

	@Get(':deploymentId/logs')
	@ApiOperation({
		summary: 'Read deployment logs',
		description:
			'Returns the most recent lines of the deployment log, filtered by age and text. New lines are announced on the log.appended realtime topic.',
		operationId: 'getDeploymentLogs',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: logLinesSchema })
	@UseGuards(DeploymentAccessGuard)
	@RequiredOrganizationPermissions({ deployments: ['read'] })
	getDeploymentLogs(
		@Param('deploymentId') deploymentId: string,
		@Query({ schema: logQuerySchema }) query: LogQuery
	): Promise<LogLinesDto> {
		return this.logs.read(
			{ kind: LogSourceKind.DEPLOYMENT, id: deploymentId },
			query
		);
	}

	@Post(':deploymentId/cancel')
	@ApiOperation({
		summary: 'Cancel a queued deployment',
		description:
			'Removes a deployment from the queue before it starts. Kill a running deployment instead.',
		operationId: 'cancelDeployment',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: deploymentSchema })
	@UseGuards(DeploymentAccessGuard)
	@RequiredOrganizationPermissions({ deployments: ['cancel'] })
	@Audit({
		action: AuditAction.CANCEL,
		targetType: AuditTarget.DEPLOYMENT,
		targetIdFromRequest: (request) => request.params.deploymentId,
	})
	async cancelDeployment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('deploymentId') deploymentId: string
	): Promise<DeploymentDto> {
		return toDeploymentDto(
			await this.deployments.cancel(authContext.organizationId, deploymentId)
		);
	}

	@Post(':deploymentId/kill')
	@ApiOperation({
		summary: 'Kill a running deployment',
		description:
			'Stops a running deployment and its machine job and marks it failed.',
		operationId: 'killDeployment',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: deploymentSchema })
	@UseGuards(DeploymentAccessGuard)
	@RequiredOrganizationPermissions({ deployments: ['cancel'] })
	@Audit({
		action: AuditAction.CANCEL,
		targetType: AuditTarget.DEPLOYMENT,
		targetIdFromRequest: (request) => request.params.deploymentId,
	})
	async killDeployment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('deploymentId') deploymentId: string
	): Promise<DeploymentDto> {
		return toDeploymentDto(
			await this.deployments.kill(authContext.organizationId, deploymentId)
		);
	}

	@Delete(':deploymentId')
	@ApiOperation({
		summary: 'Delete a deployment',
		description:
			'Deletes a finished deployment with its log and the rollback it produced. Cancel a queued deployment or kill a running one first.',
		operationId: 'deleteDeployment',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Deployment deleted',
	})
	@UseGuards(DeploymentAccessGuard)
	@RequiredOrganizationPermissions({ deployments: ['cancel'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.DEPLOYMENT,
		targetIdFromRequest: (request) => request.params.deploymentId,
	})
	deleteDeployment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('deploymentId') deploymentId: string
	): Promise<void> {
		return this.deployments.remove(authContext.organizationId, deploymentId);
	}
}
