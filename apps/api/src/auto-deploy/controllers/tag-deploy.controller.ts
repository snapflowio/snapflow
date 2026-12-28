/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { toDeploymentDto } from '../../deployment/dto/deployment.dto';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type DeployByTagDto,
	type DeployByTagResultDto,
	deployByTagResultSchema,
	deployByTagSchema,
} from '../dto/auto-deploy.dto';
import { TagDeployService } from '../services/tag-deploy.service';

@Controller('deployments')
@ApiTags(OpenApiTag.DEPLOYMENTS)
@ApiErrorResponse()
export class TagDeployController {
	constructor(private readonly deploys: TagDeployService) {}

	@Post('by-tag')
	@AllowAuthMethods([AuthMethod.API_KEY])
	@RequiredOrganizationPermissions({ services: ['deploy'] })
	@ApiOperation({
		summary: 'Deploy the services with a tag',
		description:
			'Queues a deployment of every application and Compose project with the tag that the API key can access.',
		operationId: 'deployByTag',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: deployByTagResultSchema,
	})
	@Audit({
		action: AuditAction.DEPLOY,
		targetType: AuditTarget.TAG,
		requestMetadata: { tag: ({ body }) => body?.tag },
		resultMetadata: {
			serviceIds: ({ deployments }: DeployByTagResultDto) =>
				deployments.map(({ serviceId }) => serviceId),
		},
	})
	async deployByTag(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: deployByTagSchema }) { tag }: DeployByTagDto
	): Promise<DeployByTagResultDto> {
		const deployments = await this.deploys.deploy(authContext, tag);
		return { deployments: deployments.map(toDeploymentDto) };
	}
}
