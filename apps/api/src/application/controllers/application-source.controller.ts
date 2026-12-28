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
	HttpStatus,
	Param,
	ParseEnumPipe,
	Post,
	Put,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RateLimitThrottler } from '../../infra/rate-limit/constants/rate-limit-policy.constants';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { AuditApplication } from '../decorators/audit-application.decorator';
import { type ApplicationDto, applicationSchema } from '../dto/application.dto';
import {
	type CreateDropUploadDto,
	createDropUploadSchema,
	type DropUploadDto,
	dropUploadSchema,
	type SaveApplicationBuildDto,
	type SaveDockerfileSourceDto,
	type SaveDockerSourceDto,
	type SaveDropSourceDto,
	type SaveGitProviderSourceDto,
	type SaveGitSourceDto,
	saveApplicationBuildSchema,
	saveDockerfileSourceSchema,
	saveDockerSourceSchema,
	saveDropSourceSchema,
	saveGitProviderSourceSchema,
	saveGitSourceSchema,
} from '../dto/application-source.dto';
import { ApplicationAccessGuard } from '../guards/application-access.guard';
import { ApplicationDropService } from '../services/application-drop.service';
import { ApplicationPresenter } from '../services/application-presenter.service';
import { ApplicationSourceEditor } from '../services/application-source-editor.service';

@Controller('applications/:applicationId')
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ApplicationSourceController {
	constructor(
		private readonly sources: ApplicationSourceEditor,
		private readonly drops: ApplicationDropService,
		private readonly presenter: ApplicationPresenter
	) {}

	@Put('build')
	@ApiOperation({
		summary: 'Save how an application is built',
		description:
			'Replaces the build type and all of its settings. The next deployment uses them.',
		operationId: 'saveApplicationBuild',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: applicationSchema })
	@UseGuards(ApplicationAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@AuditApplication(AuditAction.UPDATE)
	async saveBuild(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('applicationId') applicationId: string,
		@Body({ schema: saveApplicationBuildSchema }) input: SaveApplicationBuildDto
	): Promise<ApplicationDto> {
		return this.presenter.present(
			authContext,
			await this.sources.saveBuild(
				authContext.organizationId,
				applicationId,
				input
			)
		);
	}

	@Put('source/docker')
	@ApiOperation({
		summary: 'Use a docker image source',
		description:
			'Deploys the application from a docker image, with optional registry credentials.',
		operationId: 'saveApplicationDockerSource',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: applicationSchema })
	@UseGuards(ApplicationAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@AuditApplication(AuditAction.UPDATE)
	async saveDockerSource(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('applicationId') applicationId: string,
		@Body({ schema: saveDockerSourceSchema }) input: SaveDockerSourceDto
	): Promise<ApplicationDto> {
		return this.presenter.present(
			authContext,
			await this.sources.saveDocker(
				authContext.organizationId,
				applicationId,
				input
			)
		);
	}

	@Put('source/git')
	@ApiOperation({
		summary: 'Use a git repository address',
		description:
			'Builds the application from an HTTPS or SSH repository address, without a git provider.',
		operationId: 'saveApplicationGitSource',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: applicationSchema })
	@UseGuards(ApplicationAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@AuditApplication(AuditAction.UPDATE)
	async saveGitSource(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('applicationId') applicationId: string,
		@Body({ schema: saveGitSourceSchema }) input: SaveGitSourceDto
	): Promise<ApplicationDto> {
		return this.presenter.present(
			authContext,
			await this.sources.saveGit(authContext, applicationId, input)
		);
	}

	@Put('source/dockerfile')
	@ApiOperation({
		summary: 'Use a Dockerfile without a repository',
		description:
			'Builds the application from the content of a Dockerfile, with an empty build context.',
		operationId: 'saveApplicationDockerfileSource',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: applicationSchema })
	@UseGuards(ApplicationAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@AuditApplication(AuditAction.UPDATE)
	async saveDockerfileSource(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('applicationId') applicationId: string,
		@Body({ schema: saveDockerfileSourceSchema }) input: SaveDockerfileSourceDto
	): Promise<ApplicationDto> {
		return this.presenter.present(
			authContext,
			await this.sources.saveDockerfile(
				authContext.organizationId,
				applicationId,
				input
			)
		);
	}

	@Post('source/drop')
	@ThrottlerScope(RateLimitThrottler.OBJECT_STORAGE_UPLOADS)
	@ApiOperation({
		summary: 'Prepare a zip file upload',
		description:
			'Returns a link that accepts one zip file of the given size. Save the zip file as the source after the upload.',
		operationId: 'createApplicationDropUpload',
	})
	@ApiParam({ name: 'applicationId' })
	@ApiContractResponse({ status: HttpStatus.OK, schema: dropUploadSchema })
	@UseGuards(ApplicationAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	createDropUpload(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: createDropUploadSchema }) input: CreateDropUploadDto
	): Promise<DropUploadDto> {
		return this.drops.createUpload(authContext.organizationId, input);
	}

	@Put('source/drop')
	@ApiOperation({
		summary: 'Use an uploaded zip file',
		description:
			'Builds the application from an uploaded zip file. A single folder at the top of the zip file is skipped, unless the build, publish or context directory or the Dockerfile path names it.',
		operationId: 'saveApplicationDropSource',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: applicationSchema })
	@UseGuards(ApplicationAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@AuditApplication(AuditAction.UPDATE)
	async saveDropSource(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('applicationId') applicationId: string,
		@Body({ schema: saveDropSourceSchema }) input: SaveDropSourceDto
	): Promise<ApplicationDto> {
		return this.presenter.present(
			authContext,
			await this.sources.saveDrop(
				authContext.organizationId,
				applicationId,
				input
			)
		);
	}

	@Delete('source/git-provider')
	@ApiOperation({
		summary: 'Disconnect the git repository',
		description:
			'Removes the saved repositories, branches and credentials references of every git source.',
		operationId: 'disconnectApplicationGitSource',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: applicationSchema })
	@UseGuards(ApplicationAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@AuditApplication(AuditAction.UPDATE)
	async disconnectGitSource(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('applicationId') applicationId: string
	): Promise<ApplicationDto> {
		return this.presenter.present(
			authContext,
			await this.sources.disconnectGit(
				authContext.organizationId,
				applicationId
			)
		);
	}

	@Put('source/:provider')
	@ApiOperation({
		summary: 'Use a repository of a git provider',
		description:
			'Builds the application from a branch of a repository that a connected git provider can read.',
		operationId: 'saveApplicationGitProviderSource',
	})
	@ApiParam({
		name: 'provider',
		enum: GitProviderType,
		enumName: 'GitProviderType',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: applicationSchema })
	@UseGuards(ApplicationAccessGuard)
	@RequiredOrganizationPermissions({
		services: ['write'],
		git_providers: ['read'],
	})
	@AuditApplication(AuditAction.UPDATE)
	async saveGitProviderSource(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('applicationId') applicationId: string,
		@Param('provider', new ParseEnumPipe(GitProviderType))
		provider: GitProviderType,
		@Body({ schema: saveGitProviderSourceSchema })
		input: SaveGitProviderSourceDto
	): Promise<ApplicationDto> {
		return this.presenter.present(
			authContext,
			await this.sources.saveGitProvider(
				authContext,
				applicationId,
				provider,
				input
			)
		);
	}
}
