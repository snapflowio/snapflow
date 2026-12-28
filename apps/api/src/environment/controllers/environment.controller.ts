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
	HttpStatus,
	Param,
	Patch,
	Post,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import { RequireFreshSession } from '../../auth/decorators/require-fresh-session.decorator';
import { EnvVarAccessService } from '../../auth/services/env-var-access.service';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { MemberAccessService } from '../../organization/services/member-access.service';
import {
	type CreateEnvironmentDto,
	createEnvironmentSchema,
	type DuplicateEnvironmentDto,
	duplicateEnvironmentSchema,
	type EnvironmentDto,
	type EnvironmentSummaryDto,
	environmentSchema,
	environmentSummarySchema,
	type ListEnvironmentsQueryDto,
	listEnvironmentsQuerySchema,
	type UpdateEnvironmentDto,
	updateEnvironmentSchema,
} from '../dto/environment.dto';
import type { Environment } from '../entities/environment.entity';
import { EnvironmentAccessGuard } from '../guards/environment-access.guard';
import { EnvironmentService } from '../services/environment.service';

@Controller('environments')
@ApiTags(OpenApiTag.ENVIRONMENTS)
@ApiErrorResponse()
export class EnvironmentController {
	constructor(
		private readonly environments: EnvironmentService,
		private readonly memberAccess: MemberAccessService,
		private readonly envVars: EnvVarAccessService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List environments',
		description: 'Lists the environments of a project, oldest first.',
		operationId: 'listEnvironments',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: environmentSummarySchema,
		isArray: true,
	})
	@RequiredOrganizationPermissions({ environments: ['read'] })
	async listEnvironments(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listEnvironmentsQuerySchema })
		query: ListEnvironmentsQueryDto
	): Promise<EnvironmentSummaryDto[]> {
		return this.environments.listByProject(
			authContext.organizationId,
			query,
			await this.memberAccess.scopeOf(authContext)
		);
	}

	@Get(':environmentId')
	@ApiOperation({
		summary: 'Get an environment',
		description: 'Returns the environment with its variables.',
		operationId: 'getEnvironment',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: environmentSchema })
	@UseGuards(EnvironmentAccessGuard)
	@RequiredOrganizationPermissions({ environments: ['read'] })
	async getEnvironment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('environmentId') environmentId: string
	): Promise<EnvironmentDto> {
		return this.toDto(
			authContext,
			await this.environments.findOne(authContext.organizationId, environmentId)
		);
	}

	@Post()
	@ApiOperation({
		summary: 'Create an environment',
		operationId: 'createEnvironment',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: environmentSchema,
	})
	@RequiredOrganizationPermissions({ environments: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.ENVIRONMENT,
		targetIdFromResult: (result: EnvironmentDto) => result.id,
	})
	async createEnvironment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: createEnvironmentSchema }) input: CreateEnvironmentDto
	): Promise<EnvironmentDto> {
		return this.toDto(
			authContext,
			await this.environments.create(
				authContext.organizationId,
				authContext.userId,
				input,
				await this.memberAccess.scopeOf(authContext)
			)
		);
	}

	@Patch(':environmentId')
	@ApiOperation({
		summary: 'Update an environment',
		description:
			'Renames the environment, replaces its variables or changes where its services deploy. The default environment cannot be renamed.',
		operationId: 'updateEnvironment',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: environmentSchema })
	@UseGuards(EnvironmentAccessGuard)
	@RequiredOrganizationPermissions({ environments: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.ENVIRONMENT,
		targetIdFromRequest: (request) => request.params.environmentId,
	})
	async updateEnvironment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('environmentId') environmentId: string,
		@Body({ schema: updateEnvironmentSchema }) input: UpdateEnvironmentDto
	): Promise<EnvironmentDto> {
		await this.envVars.assertWritable(authContext, input.env);
		if (input.env !== undefined) {
			const saved = await this.environments.findOne(
				authContext.organizationId,
				environmentId
			);
			await this.envVars.assertSecretsUsable(
				authContext,
				[this.environments.openEnv(saved)],
				[input.env]
			);
		}
		return this.toDto(
			authContext,
			await this.environments.update(
				authContext.organizationId,
				environmentId,
				input,
				await this.memberAccess.scopeOf(authContext)
			)
		);
	}

	@Delete(':environmentId')
	@ApiOperation({
		summary: 'Delete an environment',
		description:
			'Deletes an environment without services and sandboxes. The default environment cannot be deleted.',
		operationId: 'deleteEnvironment',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Environment deleted',
	})
	@RequireFreshSession({ allowApiKeys: true })
	@UseGuards(EnvironmentAccessGuard)
	@RequiredOrganizationPermissions({ environments: ['delete'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.ENVIRONMENT,
		targetIdFromRequest: (request) => request.params.environmentId,
	})
	deleteEnvironment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('environmentId') environmentId: string
	): Promise<void> {
		return this.environments.remove(authContext.organizationId, environmentId);
	}

	@Post(':environmentId/duplicate')
	@ApiOperation({
		summary: 'Duplicate an environment',
		description:
			'Creates an environment in the same project with a copy of the variables and deploy target. Services are not copied.',
		operationId: 'duplicateEnvironment',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: environmentSchema,
	})
	@UseGuards(EnvironmentAccessGuard)
	@RequiredOrganizationPermissions({ environments: ['read', 'write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.ENVIRONMENT,
		targetIdFromResult: (result: EnvironmentDto) => result.id,
	})
	async duplicateEnvironment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('environmentId') environmentId: string,
		@Body({ schema: duplicateEnvironmentSchema })
		input: DuplicateEnvironmentDto
	): Promise<EnvironmentDto> {
		return this.toDto(
			authContext,
			await this.environments.duplicate(
				authContext.organizationId,
				environmentId,
				authContext.userId,
				input
			)
		);
	}

	private async toDto(
		authContext: OrganizationAuthContext,
		environment: Environment
	): Promise<EnvironmentDto> {
		return this.envVars.redact(
			authContext,
			await this.environments.detail(environment)
		);
	}
}
