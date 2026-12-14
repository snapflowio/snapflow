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
	Delete,
	Get,
	HttpCode,
	HttpStatus,
	Param,
	Patch,
	Post,
	Query,
	Req,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import {
	type CursorPageQuery,
	cursorPageQuerySchema,
} from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import {
	type DeleteTemplateDeploymentQuery,
	deleteTemplateDeploymentQuerySchema,
	type UpdateTemplateDeploymentRequest,
	type UpgradeTemplateDeploymentRequest,
	updateTemplateDeploymentRequestSchema,
	upgradeTemplateDeploymentRequestSchema,
} from '@snapflow/schemas/template/schemas/template-requests.schema';
import type { Request } from 'express';
import { Audit, TypedRequest } from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type TemplateDeploymentCredentialsDto,
	type TemplateDeploymentDto,
	type TemplateDeploymentPageDto,
	type TemplateDeploymentParamsDto,
	templateDeploymentCredentialsSchema,
	templateDeploymentPageSchema,
	templateDeploymentParamsSchema,
	templateDeploymentSchema,
} from '../dto/template-deployment.dto';
import { TemplateDeploymentOperationService } from '../services/template-deployment-operation.service';
import { TemplateDeploymentViewService } from '../services/template-deployment-view.service';

const DEPLOYMENT_ID_PARAM = {
	name: 'deploymentId',
	description: 'Template deployment ID',
} as const;

const deploymentTarget = (req: Request) => req.params.deploymentId;

@Controller('template-deployments')
@ApiTags(OpenApiTag.TEMPLATES)
@ApiErrorResponse()
export class TemplateDeploymentController {
	constructor(
		private readonly views: TemplateDeploymentViewService,
		private readonly operations: TemplateDeploymentOperationService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List the template deployments of the organization',
		operationId: 'listTemplateDeployments',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: templateDeploymentPageSchema,
	})
	@RequiredOrganizationPermissions({ sandboxes: ['read'] })
	list(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery
	): Promise<TemplateDeploymentPageDto> {
		return this.views.list(
			authContext.organizationId,
			query.limit,
			query.cursor
		);
	}

	@Get(':deploymentId')
	@ApiOperation({
		summary: 'Get a template deployment with its phase and connection details',
		operationId: 'getTemplateDeployment',
	})
	@ApiParam(DEPLOYMENT_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: templateDeploymentSchema,
	})
	@RequiredOrganizationPermissions({ sandboxes: ['read'] })
	get(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param({ schema: templateDeploymentParamsSchema })
		params: TemplateDeploymentParamsDto
	): Promise<TemplateDeploymentDto> {
		return this.views.get(authContext.organizationId, params.deploymentId);
	}

	@Get(':deploymentId/credentials')
	@ApiOperation({
		summary: 'Reveal the credentials of a template deployment',
		description:
			'Returns the passwords and tokens the template shows to its owner, such as a generated admin password. Every call is audited.',
		operationId: 'getTemplateDeploymentCredentials',
	})
	@ApiParam(DEPLOYMENT_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: templateDeploymentCredentialsSchema,
	})
	@RequiredOrganizationPermissions({ sandboxes: ['read'], secrets: ['read'] })
	@Audit({
		action: AuditAction.REVEAL_CREDENTIALS,
		targetType: AuditTarget.TEMPLATE_DEPLOYMENT,
		targetIdFromRequest: deploymentTarget,
	})
	credentials(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param({ schema: templateDeploymentParamsSchema })
		params: TemplateDeploymentParamsDto
	): Promise<TemplateDeploymentCredentialsDto> {
		return this.views.credentials(
			authContext.organizationId,
			params.deploymentId
		);
	}

	@Patch(':deploymentId')
	@ApiOperation({
		summary:
			'Rename a template deployment or change its inputs, environment variables or public ports',
		description:
			'Changing inputs, environment variables or public ports re-specifies the sandbox in place: it stops gracefully, keeps its volumes and address, and starts again. Errors carry a stable code: template_inputs_invalid, template_env_invalid, template_public_ports_invalid or template_public_port_unavailable.',
		operationId: 'updateTemplateDeployment',
	})
	@ApiParam(DEPLOYMENT_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: templateDeploymentSchema,
	})
	@RequiredOrganizationPermissions({ sandboxes: ['write'], secrets: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.TEMPLATE_DEPLOYMENT,
		targetIdFromRequest: deploymentTarget,
		requestMetadata: {
			body: (req: TypedRequest<UpdateTemplateDeploymentRequest>) => ({
				name: req.body?.name,
				inputs: req.body?.inputs ? Object.keys(req.body.inputs) : undefined,
				env: req.body?.env?.map(({ name }) => name),
				publicPorts: req.body?.publicPorts,
			}),
		},
	})
	update(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param({ schema: templateDeploymentParamsSchema })
		params: TemplateDeploymentParamsDto,
		@Body({ schema: updateTemplateDeploymentRequestSchema })
		request: UpdateTemplateDeploymentRequest,
		@Req() httpRequest: Request
	): Promise<TemplateDeploymentDto> {
		return this.operations.update(
			{ authContext, requestIp: httpRequest.ip },
			params.deploymentId,
			request
		);
	}

	@Post(':deploymentId/upgrade')
	@HttpCode(HttpStatus.ACCEPTED)
	@ApiOperation({
		summary: 'Upgrade a template deployment to the newest version',
		description:
			'Backs up the volumes that are backed up, stops the app gracefully, re-specifies the sandbox with the new version and starts it again. The address, ports and data are kept. On failure the phase is respec-failed and the deployment can be rolled back.',
		operationId: 'upgradeTemplateDeployment',
	})
	@ApiParam(DEPLOYMENT_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.ACCEPTED,
		schema: templateDeploymentSchema,
	})
	@RequiredOrganizationPermissions({
		sandboxes: ['write'],
		volumes: ['write'],
		secrets: ['write'],
	})
	@Audit({
		action: AuditAction.UPGRADE,
		targetType: AuditTarget.TEMPLATE_DEPLOYMENT,
		targetIdFromRequest: deploymentTarget,
		requestMetadata: {
			body: (req: TypedRequest<UpgradeTemplateDeploymentRequest>) => ({
				versionKey: req.body?.versionKey,
				inputs: req.body?.inputs ? Object.keys(req.body.inputs) : undefined,
				acceptLicences: req.body?.acceptLicences,
			}),
		},
	})
	upgrade(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param({ schema: templateDeploymentParamsSchema })
		params: TemplateDeploymentParamsDto,
		@Body({ schema: upgradeTemplateDeploymentRequestSchema })
		request: UpgradeTemplateDeploymentRequest,
		@Req() httpRequest: Request
	): Promise<TemplateDeploymentDto> {
		return this.operations.upgrade(
			{ authContext, requestIp: httpRequest.ip },
			params.deploymentId,
			request
		);
	}

	@Post(':deploymentId/rollback')
	@HttpCode(HttpStatus.ACCEPTED)
	@ApiOperation({
		summary: 'Roll a template deployment back to its previous version',
		description:
			'Re-specifies the sandbox with the version it ran before the last upgrade. Volume data is not restored; restore a volume backup with restoreVolume if the new version changed the data.',
		operationId: 'rollbackTemplateDeployment',
	})
	@ApiParam(DEPLOYMENT_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.ACCEPTED,
		schema: templateDeploymentSchema,
	})
	@RequiredOrganizationPermissions({ sandboxes: ['write'], secrets: ['write'] })
	@Audit({
		action: AuditAction.ROLLBACK,
		targetType: AuditTarget.TEMPLATE_DEPLOYMENT,
		targetIdFromRequest: deploymentTarget,
	})
	rollback(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param({ schema: templateDeploymentParamsSchema })
		params: TemplateDeploymentParamsDto,
		@Req() httpRequest: Request
	): Promise<TemplateDeploymentDto> {
		return this.operations.rollback(
			{ authContext, requestIp: httpRequest.ip },
			params.deploymentId
		);
	}

	@Post(':deploymentId/retry')
	@HttpCode(HttpStatus.ACCEPTED)
	@ApiOperation({
		summary: 'Retry a failed template deployment',
		description:
			'Starts the sandbox of a failed deployment again, or repeats the re-specification of a deployment whose upgrade or reconfiguration failed.',
		operationId: 'retryTemplateDeployment',
	})
	@ApiParam(DEPLOYMENT_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.ACCEPTED,
		schema: templateDeploymentSchema,
	})
	@RequiredOrganizationPermissions({ sandboxes: ['write'], secrets: ['write'] })
	@Audit({
		action: AuditAction.RETRY,
		targetType: AuditTarget.TEMPLATE_DEPLOYMENT,
		targetIdFromRequest: deploymentTarget,
	})
	retry(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param({ schema: templateDeploymentParamsSchema })
		params: TemplateDeploymentParamsDto,
		@Req() httpRequest: Request
	): Promise<TemplateDeploymentDto> {
		return this.operations.retry(
			{ authContext, requestIp: httpRequest.ip },
			params.deploymentId
		);
	}

	@Delete(':deploymentId')
	@HttpCode(HttpStatus.ACCEPTED)
	@ApiOperation({
		summary: 'Delete a template deployment',
		description:
			'Stops the app gracefully and deletes its sandbox, exposures, ports and address. Volumes and generated secrets are kept unless deleteData is true. Secrets you entered and licence acceptances are always kept.',
		operationId: 'deleteTemplateDeployment',
	})
	@ApiParam(DEPLOYMENT_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.ACCEPTED,
		schema: templateDeploymentSchema,
	})
	@RequiredOrganizationPermissions({ sandboxes: ['delete'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.TEMPLATE_DEPLOYMENT,
		targetIdFromRequest: deploymentTarget,
		requestMetadata: {
			query: (req) => ({ deleteData: req.query.deleteData }),
		},
	})
	delete(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param({ schema: templateDeploymentParamsSchema })
		params: TemplateDeploymentParamsDto,
		@Query({ schema: deleteTemplateDeploymentQuerySchema })
		query: DeleteTemplateDeploymentQuery,
		@Req() httpRequest: Request
	): Promise<TemplateDeploymentDto> {
		return this.operations.delete(
			{ authContext, requestIp: httpRequest.ip },
			params.deploymentId,
			query
		);
	}
}
