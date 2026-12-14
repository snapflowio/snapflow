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
	Headers,
	HttpCode,
	HttpStatus,
	Param,
	Post,
	Req,
	Res,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Audit, TypedRequest } from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { ApiPaymentRequiredResponse } from '../../sandbox/decorators/api-payment-required-response.decorator';
import {
	type TemplateParamsDto,
	templateParamsSchema,
} from '../dto/template.dto';
import {
	type DeployTemplateRequestDto,
	deployTemplateRequestSchema,
	type TemplateDeploymentDto,
	templateDeploymentSchema,
} from '../dto/template-deployment.dto';
import { TemplateDeployService } from '../services/template-deploy.service';

@Controller('templates')
@ApiTags(OpenApiTag.TEMPLATES)
@ApiErrorResponse()
export class TemplateDeployController {
	constructor(private readonly deployments: TemplateDeployService) {}

	@Post(':templateId/deployments')
	@HttpCode(HttpStatus.ACCEPTED)
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@ApiOperation({
		summary: 'Deploy a one-click template',
		description:
			'Creates the secrets, volumes, sandbox, exposures and address of the template in one step and returns the deployment before it has started. Poll getTemplateDeployment until its phase is ready. Errors carry a stable code: template_unavailable, template_licence_not_accepted, template_inputs_invalid, template_resources_invalid, template_volumes_invalid, template_env_invalid, template_public_ports_invalid or template_public_port_unavailable, plus the sandbox creation codes.',
		operationId: 'deployTemplate',
	})
	@ApiParam({
		name: 'templateId',
		description: 'Template ID, such as minecraft-java',
	})
	@ApiContractResponse({
		status: HttpStatus.ACCEPTED,
		description: 'The deployment was durably accepted.',
		schema: templateDeploymentSchema,
	})
	@ApiPaymentRequiredResponse()
	@RequiredOrganizationPermissions({
		sandboxes: ['write'],
		volumes: ['write'],
		secrets: ['write'],
	})
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.TEMPLATE_DEPLOYMENT,
		targetIdFromResult: (result: TemplateDeploymentDto) => result?.id,
		requestMetadata: {
			params: (req) => ({ templateId: req.params.templateId }),
			body: (req: TypedRequest<DeployTemplateRequestDto>) => ({
				name: req.body?.name,
				versionKey: req.body?.versionKey,
				inputs: req.body?.inputs ? Object.keys(req.body.inputs) : undefined,
				acceptLicences: req.body?.acceptLicences,
				resources: req.body?.resources,
				volumes: req.body?.volumes,
				env: req.body?.env?.map(({ name }) => name),
				publicPorts: req.body?.publicPorts,
				placement: req.body?.placement,
			}),
		},
	})
	async deploy(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param({ schema: templateParamsSchema }) params: TemplateParamsDto,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) idempotencyKey: string,
		@Body({ schema: deployTemplateRequestSchema })
		request: DeployTemplateRequestDto,
		@Req() httpRequest: Request,
		@Res({ passthrough: true }) response: Response
	): Promise<TemplateDeploymentDto> {
		const result = await this.deployments.deploy({
			templateId: params.templateId,
			request,
			authContext,
			idempotencyKey,
			httpRequest,
		});
		if (result.replayed) {
			response.setHeader(CustomHeaders.IDEMPOTENCY_REPLAYED.name, 'true');
		}
		return result.body;
	}
}
