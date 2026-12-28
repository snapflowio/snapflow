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
	Get,
	HttpStatus,
	Param,
	Post,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type GitProviderTestDto,
	gitProviderTestSchema,
} from '../dto/git-provider.dto';
import {
	type GitBranchPageDto,
	type GitBranchQuery,
	type GitRepositoryPageDto,
	type GitRepositoryQuery,
	gitBranchPageSchema,
	gitBranchQuerySchema,
	gitRepositoryPageSchema,
	gitRepositoryQuerySchema,
	type ListRemoteBranchesDto,
	listRemoteBranchesSchema,
} from '../dto/git-repository.dto';
import { GitProviderAccessGuard } from '../guards/git-provider-access.guard';
import { GitProviderService } from '../services/git-provider.service';
import { GitRepositoryService } from '../services/git-repository.service';

@Controller()
@ApiTags(OpenApiTag.GIT_PROVIDERS)
@ApiErrorResponse()
export class GitRepositoryController {
	constructor(
		private readonly providers: GitProviderService,
		private readonly repositories: GitRepositoryService
	) {}

	@Post('git-providers/:gitProviderId/test')
	@ApiOperation({
		summary: 'Test a git provider',
		description: 'Lists repositories with the saved access.',
		operationId: 'testGitProvider',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: gitProviderTestSchema })
	@UseGuards(GitProviderAccessGuard)
	@RequiredOrganizationPermissions({ git_providers: ['read'] })
	async testGitProvider(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('gitProviderId') gitProviderId: string
	): Promise<GitProviderTestDto> {
		return this.repositories.test(
			await this.providers.findOne(authContext, gitProviderId)
		);
	}

	@Get('git-providers/:gitProviderId/repositories')
	@ApiOperation({
		summary: 'List repositories',
		operationId: 'listGitRepositories',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: gitRepositoryPageSchema,
	})
	@UseGuards(GitProviderAccessGuard)
	@RequiredOrganizationPermissions({ git_providers: ['read'] })
	async listGitRepositories(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('gitProviderId') gitProviderId: string,
		@Query({ schema: gitRepositoryQuerySchema }) query: GitRepositoryQuery
	): Promise<GitRepositoryPageDto> {
		return this.repositories.repositories(
			await this.providers.findOne(authContext, gitProviderId),
			query
		);
	}

	@Get('git-providers/:gitProviderId/branches')
	@ApiOperation({
		summary: 'List branches of a repository',
		operationId: 'listGitBranches',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: gitBranchPageSchema })
	@UseGuards(GitProviderAccessGuard)
	@RequiredOrganizationPermissions({ git_providers: ['read'] })
	async listGitBranches(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('gitProviderId') gitProviderId: string,
		@Query({ schema: gitBranchQuerySchema })
		{ repository, ...query }: GitBranchQuery
	): Promise<GitBranchPageDto> {
		return this.repositories.branches(
			await this.providers.findOne(authContext, gitProviderId),
			repository,
			query
		);
	}

	@Post('git-remote/branches')
	@ApiOperation({
		summary: 'List branches of a repository address',
		description:
			'Connects to an HTTPS or SSH repository address without a git provider. The first SSH connection to a server saves its host key.',
		operationId: 'listRemoteGitBranches',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: gitBranchPageSchema })
	@RequiredOrganizationPermissions({
		git_providers: ['read'],
		ssh_keys: ['read'],
	})
	listRemoteGitBranches(
		@IsOrganizationAuthContext() { organizationId }: OrganizationAuthContext,
		@Body({ schema: listRemoteBranchesSchema })
		{ url, sshKeyId, ...query }: ListRemoteBranchesDto
	): Promise<GitBranchPageDto> {
		return this.repositories.remoteBranches(
			organizationId,
			url,
			sshKeyId,
			query
		);
	}
}
