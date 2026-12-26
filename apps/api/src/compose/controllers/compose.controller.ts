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
import { AuditCompose } from '../decorators/audit-compose.decorator';
import {
	type ComposeConvertedDto,
	type ComposeDto,
	type ComposeServicesDto,
	type ComposeServicesQueryDto,
	type CreateComposeDto,
	composeConvertedSchema,
	composeSchema,
	composeServicesQuerySchema,
	composeServicesSchema,
	createComposeSchema,
	type DeleteComposeQueryDto,
	deleteComposeQuerySchema,
	type SaveComposeEnvironmentDto,
	saveComposeEnvironmentSchema,
	type UpdateComposeDto,
	updateComposeSchema,
} from '../dto/compose.dto';
import { ComposeAccessGuard } from '../guards/compose-access.guard';
import { ComposeService } from '../services/compose.service';
import { ComposeInspectionService } from '../services/compose-inspection.service';
import { ComposePresenter } from '../services/compose-presenter.service';

@Controller('compose')
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ComposeController {
	constructor(
		private readonly projects: ComposeService,
		private readonly inspection: ComposeInspectionService,
		private readonly actions: ServiceActionService,
		private readonly deletion: ServiceDeletionService,
		private readonly memberAccess: MemberAccessService,
		private readonly envVars: EnvVarAccessService,
		private readonly presenter: ComposePresenter
	) {}

	@Post()
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Create a Compose project',
		description:
			'Creates a Compose project in an environment. Write its Compose file or choose a repository, then deploy it. All its containers run together in one virtual machine.',
		operationId: 'createCompose',
	})
	@RequireImmediatePerformance()
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: composeSchema })
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.COMPOSE,
		targetIdFromResult: (result: ComposeDto) => result.id,
	})
	async createCompose(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: createComposeSchema }) input: CreateComposeDto
	): Promise<ComposeDto> {
		return this.presenter.present(
			authContext,
			await this.projects.create(
				authContext.organizationId,
				authContext.userId,
				input,
				await this.memberAccess.scopeOf(authContext)
			)
		);
	}

	@Get(':composeId')
	@ApiOperation({ summary: 'Get a Compose project', operationId: 'getCompose' })
	@ApiContractResponse({ status: HttpStatus.OK, schema: composeSchema })
	@UseGuards(ComposeAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	async getCompose(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('composeId') composeId: string
	): Promise<ComposeDto> {
		return this.presenter.present(
			authContext,
			await this.projects.findOne(authContext.organizationId, composeId)
		);
	}

	@Patch(':composeId')
	@ApiOperation({
		summary: 'Update a Compose project',
		description:
			'Changes the name, resources, deploy target and automatic deployments. The app name never changes.',
		operationId: 'updateCompose',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: composeSchema })
	@UseGuards(ComposeAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@AuditCompose(AuditAction.UPDATE)
	async updateCompose(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('composeId') composeId: string,
		@Body({ schema: updateComposeSchema }) input: UpdateComposeDto
	): Promise<ComposeDto> {
		return this.presenter.present(
			authContext,
			await this.projects.update(authContext.organizationId, composeId, input)
		);
	}

	@Delete(':composeId')
	@ApiOperation({
		summary: 'Delete a Compose project',
		description:
			'Stops and removes the project with its containers and deployments. The data volume is kept as a detached volume unless deleteVolumes is set, and the files of its backups stay in their destinations unless deleteBackupFiles is set.',
		operationId: 'deleteCompose',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Compose project deleted',
	})
	@RequireFreshSession({ allowApiKeys: true })
	@UseGuards(ComposeAccessGuard)
	@RequiredOrganizationPermissions({ services: ['delete'] })
	@AuditCompose(AuditAction.DELETE)
	deleteCompose(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('composeId') composeId: string,
		@Query({ schema: deleteComposeQuerySchema }) query: DeleteComposeQueryDto
	): Promise<void> {
		return this.deletion.remove(authContext.organizationId, composeId, query);
	}

	@Put(':composeId/environment')
	@ApiOperation({
		summary: 'Save the environment of a Compose project',
		description:
			'Replaces the variables the Compose file can use. Fields that are left out stay as they are.',
		operationId: 'saveComposeEnvironment',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: composeSchema })
	@UseGuards(ComposeAccessGuard)
	@RequiredOrganizationPermissions({
		services: ['read'],
		env_vars: ['write'],
	})
	@AuditCompose(AuditAction.UPDATE)
	async saveEnvironment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('composeId') composeId: string,
		@Body({ schema: saveComposeEnvironmentSchema })
		input: SaveComposeEnvironmentDto
	): Promise<ComposeDto> {
		const record = await this.projects.findOne(
			authContext.organizationId,
			composeId
		);
		await this.envVars.assertSecretsUsable(
			authContext,
			[this.projects.environment(record)],
			[input.env]
		);
		return this.presenter.present(
			authContext,
			await this.projects.saveEnvironment(
				authContext.organizationId,
				composeId,
				input
			)
		);
	}

	@Get(':composeId/services')
	@ApiOperation({
		summary: 'List the services of a Compose file',
		description:
			'Lists the names to choose from for domains, ports and mounts. A project from a repository answers with its last deployed file unless the latest one is asked for; reading a repository can take a minute.',
		operationId: 'listComposeServices',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: composeServicesSchema })
	@UseGuards(ComposeAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	listServices(
		@IsOrganizationAuthContext() { organizationId }: OrganizationAuthContext,
		@Param('composeId') composeId: string,
		@Query({ schema: composeServicesQuerySchema })
		{ latest }: ComposeServicesQueryDto
	): Promise<ComposeServicesDto> {
		return this.inspection.services(organizationId, composeId, latest);
	}

	@Get(':composeId/converted')
	@ApiOperation({
		summary: 'Get what a Compose project runs',
		description:
			'Returns the Compose file of the last deployment with its variables filled in, and the containers the machine runs.',
		operationId: 'getConvertedCompose',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: composeConvertedSchema,
	})
	@UseGuards(ComposeAccessGuard)
	@RequiredOrganizationPermissions({
		services: ['read'],
		env_vars: ['read'],
	})
	getConverted(
		@IsOrganizationAuthContext() { organizationId }: OrganizationAuthContext,
		@Param('composeId') composeId: string
	): Promise<ComposeConvertedDto> {
		return this.inspection.converted(organizationId, composeId);
	}

	@Post(':composeId/clean-queue')
	@ApiOperation({
		summary: 'Clean the deployment queue of a Compose project',
		description:
			'Cancels the queued deployments of the project; a running deployment continues.',
		operationId: 'cleanComposeQueue',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Queue cleaned',
	})
	@UseGuards(ComposeAccessGuard)
	@RequiredOrganizationPermissions({ deployments: ['cancel'] })
	@AuditCompose(AuditAction.CLEAN_QUEUE)
	cleanQueue(
		@IsOrganizationAuthContext() { organizationId }: OrganizationAuthContext,
		@Param('composeId') composeId: string
	): Promise<void> {
		return this.actions.cleanQueue(organizationId, composeId);
	}
}
