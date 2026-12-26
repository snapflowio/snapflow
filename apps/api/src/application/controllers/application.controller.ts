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
import { RequireImmediatePerformance } from '../../legal/decorators/consumer-declaration.decorator';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { MemberAccessService } from '../../organization/services/member-access.service';
import { ServiceActionService } from '../../service/services/actions/service-action.service';
import { ServiceDeletionService } from '../../service/services/actions/service-deletion.service';
import { AuditApplication } from '../decorators/audit-application.decorator';
import {
	type ApplicationDto,
	applicationSchema,
	type CreateApplicationDto,
	createApplicationSchema,
	type DeleteApplicationQueryDto,
	deleteApplicationQuerySchema,
	type SaveApplicationEnvironmentDto,
	saveApplicationEnvironmentSchema,
	type UpdateApplicationDto,
	updateApplicationSchema,
} from '../dto/application.dto';
import { ApplicationAccessGuard } from '../guards/application-access.guard';
import { ApplicationService } from '../services/application.service';
import { ApplicationPresenter } from '../services/application-presenter.service';

@Controller('applications')
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ApplicationController {
	constructor(
		private readonly applications: ApplicationService,
		private readonly actions: ServiceActionService,
		private readonly deletion: ServiceDeletionService,
		private readonly memberAccess: MemberAccessService,
		private readonly envVars: EnvVarAccessService,
		private readonly presenter: ApplicationPresenter
	) {}

	@Post()
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Create an application',
		description:
			'Creates an application in an environment; set its source, then deploy it.',
		operationId: 'createApplication',
	})
	@RequireImmediatePerformance()
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: applicationSchema,
	})
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.APPLICATION,
		targetIdFromResult: (result: ApplicationDto) => result.id,
	})
	async createApplication(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: createApplicationSchema }) input: CreateApplicationDto
	): Promise<ApplicationDto> {
		return this.presenter.present(
			authContext,
			await this.applications.create(
				authContext.organizationId,
				authContext.userId,
				input,
				await this.memberAccess.scopeOf(authContext)
			)
		);
	}

	@Get(':applicationId')
	@ApiOperation({
		summary: 'Get an application',
		operationId: 'getApplication',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: applicationSchema })
	@UseGuards(ApplicationAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	async getApplication(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('applicationId') applicationId: string
	): Promise<ApplicationDto> {
		return this.presenter.present(
			authContext,
			await this.applications.findOne(authContext.organizationId, applicationId)
		);
	}

	@Patch(':applicationId')
	@ApiOperation({
		summary: 'Update an application',
		description:
			'Changes the name, resources, runtime settings and deploy target. The app name never changes.',
		operationId: 'updateApplication',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: applicationSchema })
	@UseGuards(ApplicationAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@AuditApplication(AuditAction.UPDATE)
	async updateApplication(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('applicationId') applicationId: string,
		@Body({ schema: updateApplicationSchema }) input: UpdateApplicationDto
	): Promise<ApplicationDto> {
		return this.presenter.present(
			authContext,
			await this.applications.update(
				authContext.organizationId,
				applicationId,
				input
			)
		);
	}

	@Delete(':applicationId')
	@ApiOperation({
		summary: 'Delete an application',
		description:
			'Stops and removes the application with its workloads and deployments. The data volume is kept as a detached volume unless deleteVolumes is set, and the files of its backups stay in their destinations unless deleteBackupFiles is set.',
		operationId: 'deleteApplication',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Application deleted',
	})
	@RequireFreshSession({ allowApiKeys: true })
	@UseGuards(ApplicationAccessGuard)
	@RequiredOrganizationPermissions({ services: ['delete'] })
	@AuditApplication(AuditAction.DELETE)
	deleteApplication(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('applicationId') applicationId: string,
		@Query({ schema: deleteApplicationQuerySchema })
		query: DeleteApplicationQueryDto
	): Promise<void> {
		return this.deletion.remove(
			authContext.organizationId,
			applicationId,
			query
		);
	}

	@Put(':applicationId/environment')
	@ApiOperation({
		summary: 'Save the environment of an application',
		description:
			'Replaces the service variables, build arguments and build secrets, and the ones of preview deployments. Fields that are left out stay as they are.',
		operationId: 'saveApplicationEnvironment',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: applicationSchema })
	@UseGuards(ApplicationAccessGuard)
	@RequiredOrganizationPermissions({
		services: ['read'],
		env_vars: ['write'],
	})
	@AuditApplication(AuditAction.UPDATE)
	async saveEnvironment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('applicationId') applicationId: string,
		@Body({ schema: saveApplicationEnvironmentSchema })
		input: SaveApplicationEnvironmentDto
	): Promise<ApplicationDto> {
		const saved = this.applications.secrets(
			await this.applications.findOne(authContext.organizationId, applicationId)
		);
		await this.envVars.assertSecretsUsable(
			authContext,
			[
				saved.env,
				saved.buildArgs,
				saved.buildSecrets,
				saved.previewEnv,
				saved.previewBuildArgs,
				saved.previewBuildSecrets,
			],
			[
				input.env,
				input.buildArgs,
				input.buildSecrets,
				input.previewEnv,
				input.previewBuildArgs,
				input.previewBuildSecrets,
			]
		);
		return this.presenter.present(
			authContext,
			await this.applications.saveEnvironment(
				authContext.organizationId,
				applicationId,
				input
			)
		);
	}

	@Post(':applicationId/clean-queue')
	@ApiOperation({
		summary: 'Clean the deployment queue',
		description:
			'Cancels the queued deployments of the application; a running deployment continues.',
		operationId: 'cleanApplicationQueue',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Queue cleaned',
	})
	@UseGuards(ApplicationAccessGuard)
	@RequiredOrganizationPermissions({ deployments: ['cancel'] })
	@AuditApplication(AuditAction.CLEAN_QUEUE)
	cleanQueue(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('applicationId') applicationId: string
	): Promise<void> {
		return this.actions.cleanQueue(authContext.organizationId, applicationId);
	}
}
