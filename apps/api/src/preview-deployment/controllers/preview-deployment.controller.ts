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
import {
	type DeploymentDto,
	deploymentSchema,
	toDeploymentDto,
} from '../../deployment/dto/deployment.dto';
import { credentialOrigin } from '../../deployment/utils/deployment-origin.util';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { ServiceAccessGuard } from '../../service/guards/service-access.guard';
import {
	type PreviewDeploymentDto,
	type PreviewDeploymentListDto,
	previewDeploymentListSchema,
	previewDeploymentSchema,
	toPreviewDeploymentDto,
} from '../dto/preview-deployment.dto';
import { PreviewDeploymentAccessGuard } from '../guards/preview-deployment-access.guard';
import { PreviewDeploymentService } from '../services/preview-deployment.service';
import { PreviewRemovalService } from '../services/preview-removal.service';

@Controller()
@ApiTags(OpenApiTag.DEPLOYMENTS)
@ApiErrorResponse()
export class PreviewDeploymentController {
	constructor(
		private readonly previews: PreviewDeploymentService,
		private readonly removals: PreviewRemovalService
	) {}

	@Get('services/:serviceId/previews')
	@ApiOperation({
		summary: 'List the previews of an application',
		description:
			'Lists the pull request previews of an application with their deployments, newest first. Other kinds of services have no previews and answer 404.',
		operationId: 'listPreviewDeployments',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: previewDeploymentListSchema,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({
		services: ['read'],
		deployments: ['read'],
	})
	async listPreviewDeployments(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<PreviewDeploymentListDto> {
		const previews = await this.previews.listForApplication(
			authContext.organizationId,
			serviceId
		);
		return { items: previews.map(toPreviewDeploymentDto) };
	}

	@Get('previews/:previewId')
	@ApiOperation({
		summary: 'Get a preview',
		operationId: 'getPreviewDeployment',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: previewDeploymentSchema,
	})
	@UseGuards(PreviewDeploymentAccessGuard)
	@RequiredOrganizationPermissions({
		services: ['read'],
		deployments: ['read'],
	})
	async getPreviewDeployment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('previewId') previewId: string
	): Promise<PreviewDeploymentDto> {
		return toPreviewDeploymentDto(
			await this.previews.findOne(authContext.organizationId, previewId)
		);
	}

	@Post('previews/:previewId/redeploy')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Redeploy a preview',
		description:
			'Builds the last known commit of the pull request again with the current preview settings and variables of the application.',
		operationId: 'redeployPreviewDeployment',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: deploymentSchema,
	})
	@UseGuards(PreviewDeploymentAccessGuard)
	@RequiredOrganizationPermissions({ services: ['deploy'] })
	@Audit({
		action: AuditAction.DEPLOY,
		targetType: AuditTarget.PREVIEW_DEPLOYMENT,
		targetIdFromRequest: (request) => request.params.previewId,
	})
	async redeployPreviewDeployment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('previewId') previewId: string
	): Promise<DeploymentDto> {
		return toDeploymentDto(
			await this.previews.redeploy(
				authContext.organizationId,
				previewId,
				credentialOrigin(authContext.credential)
			)
		);
	}

	@Delete('previews/:previewId')
	@ApiOperation({
		summary: 'Delete a preview',
		description:
			'Stops the preview and deletes it with its host and deployments. The next push to the pull request creates a new one.',
		operationId: 'deletePreviewDeployment',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Preview deleted',
	})
	@UseGuards(PreviewDeploymentAccessGuard)
	@RequiredOrganizationPermissions({ deployments: ['cancel'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.PREVIEW_DEPLOYMENT,
		targetIdFromRequest: (request) => request.params.previewId,
	})
	deletePreviewDeployment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('previewId') previewId: string
	): Promise<void> {
		return this.removals.remove(authContext.organizationId, previewId);
	}
}
