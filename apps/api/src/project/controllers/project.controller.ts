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
	Put,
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
import {
	type EnvironmentDto,
	environmentSchema,
} from '../../environment/dto/environment.dto';
import { EnvironmentService } from '../../environment/services/environment.service';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { MemberAccessService } from '../../organization/services/member-access.service';
import {
	type CreateProjectDto,
	createProjectSchema,
	type DuplicateProjectDto,
	duplicateProjectSchema,
	type ListProjectsQueryDto,
	listProjectsQuerySchema,
	type ProjectDto,
	type ProjectPageDto,
	projectPageSchema,
	projectSchema,
	type ReplaceProjectTagsDto,
	replaceProjectTagsSchema,
	type UpdateProjectDto,
	updateProjectSchema,
} from '../dto/project.dto';
import {
	type ProjectStatisticsDto,
	projectStatisticsSchema,
} from '../dto/project-statistics.dto';
import type { Project } from '../entities/project.entity';
import { ProjectAccessGuard } from '../guards/project-access.guard';
import { ProjectService } from '../services/project.service';
import { ProjectDuplicationService } from '../services/project-duplication.service';
import { ProjectStatisticsService } from '../services/project-statistics.service';

@Controller('projects')
@ApiTags(OpenApiTag.PROJECTS)
@ApiErrorResponse()
export class ProjectController {
	constructor(
		private readonly projects: ProjectService,
		private readonly statistics: ProjectStatisticsService,
		private readonly duplication: ProjectDuplicationService,
		private readonly environments: EnvironmentService,
		private readonly memberAccess: MemberAccessService,
		private readonly envVars: EnvVarAccessService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List projects',
		description:
			'Lists the projects of the organization, newest first, with optional search.',
		operationId: 'listProjects',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: projectPageSchema })
	@RequiredOrganizationPermissions({ projects: ['read'] })
	async listProjects(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listProjectsQuerySchema }) query: ListProjectsQueryDto
	): Promise<ProjectPageDto> {
		return this.projects.list(
			authContext.organizationId,
			query,
			await this.memberAccess.scopeOf(authContext)
		);
	}

	@Get('statistics')
	@ApiOperation({
		summary: 'Get project statistics',
		description:
			'Counts the projects, environments, services, sandboxes in projects and recent deployments you can access.',
		operationId: 'getProjectStatistics',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: projectStatisticsSchema,
	})
	@RequiredOrganizationPermissions({ projects: ['read'], services: ['read'] })
	getProjectStatistics(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<ProjectStatisticsDto> {
		return this.statistics.statistics(authContext);
	}

	@Get(':projectId')
	@ApiOperation({
		summary: 'Get a project',
		description:
			'Returns the project with its variables, tags and environments.',
		operationId: 'getProject',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: projectSchema })
	@UseGuards(ProjectAccessGuard)
	@RequiredOrganizationPermissions({ projects: ['read'] })
	async getProject(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('projectId') projectId: string
	): Promise<ProjectDto> {
		return this.present(
			authContext,
			await this.projects.findOne(authContext.organizationId, projectId)
		);
	}

	@Post()
	@ApiOperation({
		summary: 'Create a project',
		description: 'Creates a project with its default production environment.',
		operationId: 'createProject',
	})
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: projectSchema })
	@RequiredOrganizationPermissions({ projects: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.PROJECT,
		targetIdFromResult: (result: ProjectDto) => result.id,
	})
	async createProject(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: createProjectSchema }) input: CreateProjectDto
	): Promise<ProjectDto> {
		await this.memberAccess.assertMayAddProjects(authContext);
		await this.envVars.assertWritable(authContext, input.env);
		await this.envVars.assertSecretsUsable(authContext, [], [input.env]);
		return this.present(
			authContext,
			await this.projects.create(
				authContext.organizationId,
				authContext.userId,
				input
			)
		);
	}

	@Patch(':projectId')
	@ApiOperation({ summary: 'Update a project', operationId: 'updateProject' })
	@ApiContractResponse({ status: HttpStatus.OK, schema: projectSchema })
	@UseGuards(ProjectAccessGuard)
	@RequiredOrganizationPermissions({ projects: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.PROJECT,
		targetIdFromRequest: (request) => request.params.projectId,
	})
	async updateProject(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('projectId') projectId: string,
		@Body({ schema: updateProjectSchema }) input: UpdateProjectDto
	): Promise<ProjectDto> {
		await this.envVars.assertWritable(authContext, input.env);
		if (input.env !== undefined) {
			const saved = await this.projects.findOne(
				authContext.organizationId,
				projectId
			);
			await this.envVars.assertSecretsUsable(
				authContext,
				[this.projects.openEnv(saved)],
				[input.env]
			);
		}
		return this.present(
			authContext,
			await this.projects.update(authContext.organizationId, projectId, input)
		);
	}

	@Delete(':projectId')
	@ApiOperation({
		summary: 'Delete a project',
		description:
			'Deletes a project and its environments. Only a project without services and sandboxes can be deleted.',
		operationId: 'deleteProject',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Project deleted',
	})
	@RequireFreshSession({ allowApiKeys: true })
	@UseGuards(ProjectAccessGuard)
	@RequiredOrganizationPermissions({ projects: ['delete'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.PROJECT,
		targetIdFromRequest: (request) => request.params.projectId,
	})
	deleteProject(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('projectId') projectId: string
	): Promise<void> {
		return this.projects.remove(authContext.organizationId, projectId);
	}

	@Put(':projectId/tags')
	@ApiOperation({
		summary: 'Replace the tags of a project',
		operationId: 'replaceProjectTags',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: projectSchema })
	@UseGuards(ProjectAccessGuard)
	@RequiredOrganizationPermissions({ projects: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.PROJECT,
		targetIdFromRequest: (request) => request.params.projectId,
	})
	async replaceProjectTags(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('projectId') projectId: string,
		@Body({ schema: replaceProjectTagsSchema }) input: ReplaceProjectTagsDto
	): Promise<ProjectDto> {
		return this.present(
			authContext,
			await this.projects.replaceTags(
				authContext.organizationId,
				projectId,
				input.tagIds
			)
		);
	}

	@Post(':projectId/duplicate')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Duplicate a project',
		description:
			'Copies the selected services of an environment into a new project or into an existing environment. Returns the environment the services were copied into.',
		operationId: 'duplicateProject',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: environmentSchema,
	})
	@UseGuards(ProjectAccessGuard)
	@RequiredOrganizationPermissions({
		projects: ['write'],
		services: ['read', 'write'],
	})
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.PROJECT,
		targetIdFromResult: (result: EnvironmentDto) => result.projectId,
	})
	async duplicateProject(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('projectId') projectId: string,
		@Body({ schema: duplicateProjectSchema }) input: DuplicateProjectDto
	): Promise<EnvironmentDto> {
		if (input.targetEnvironmentId === null) {
			await this.memberAccess.assertMayAddProjects(authContext);
		}
		const environment = await this.duplication.duplicate(
			authContext.organizationId,
			projectId,
			authContext.userId,
			input,
			await this.memberAccess.scopeOf(authContext)
		);
		return this.envVars.redact(
			authContext,
			await this.environments.detail(environment)
		);
	}

	private async present(
		authContext: OrganizationAuthContext,
		project: Project
	): Promise<ProjectDto> {
		return this.envVars.redact(
			authContext,
			await this.projects.detail(
				project,
				await this.memberAccess.scopeOf(authContext)
			)
		);
	}
}
