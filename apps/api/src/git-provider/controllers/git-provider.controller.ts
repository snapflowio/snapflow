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
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { RequireFreshSession } from '../../auth/decorators/require-fresh-session.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { GIT_PROVIDER_ROUTE } from '../constants/git-provider.constants';
import { OAUTH_PROVIDER } from '../constants/oauth-provider.constants';
import {
	type CreateGithubAppDto,
	type CreateGitProviderDto,
	createGithubAppSchema,
	createGitProviderSchema,
	type GithubAppRegistrationDto,
	type GitOauthApplicationDto,
	type GitProviderConnectionDto,
	type GitProviderDto,
	githubAppRegistrationSchema,
	gitOauthApplicationSchema,
	gitProviderConnectionSchema,
	gitProviderSchema,
	toGitProviderDto,
	type UpdateGitProviderDto,
	updateGitProviderSchema,
} from '../dto/git-provider.dto';
import { GitProviderAccessGuard } from '../guards/git-provider-access.guard';
import { GitConnectionService } from '../services/git-connection.service';
import { GitProviderService } from '../services/git-provider.service';
import { GitProviderUrlService } from '../services/git-provider-url.service';

function providerAuditBody({
	body,
}: TypedRequest<
	Partial<CreateGitProviderDto & CreateGithubAppDto & UpdateGitProviderDto>
>) {
	return {
		type: body?.type,
		name: body?.name,
		url: URL.parse(String(body?.url))?.origin,
		organization: body?.organization,
		clientId: body?.clientId,
		namespaces: body?.namespaces,
		sharedWithOrganization: body?.sharedWithOrganization,
	};
}

@Controller(GIT_PROVIDER_ROUTE.CONTROLLER)
@ApiTags(OpenApiTag.GIT_PROVIDERS)
@ApiErrorResponse()
export class GitProviderController {
	constructor(
		private readonly providers: GitProviderService,
		private readonly connections: GitConnectionService,
		private readonly urls: GitProviderUrlService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List git providers',
		description:
			'Lists your git providers and the ones shared with the organization, newest first. Owners and admins see all of them. Credentials are never returned.',
		operationId: 'listGitProviders',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: gitProviderSchema,
		isArray: true,
	})
	@RequiredOrganizationPermissions({ git_providers: ['read'] })
	async listGitProviders(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<GitProviderDto[]> {
		const providers = await this.providers.list(authContext);
		return providers.map((provider) => toGitProviderDto(provider, authContext));
	}

	@Post()
	@ApiOperation({
		summary: 'Add a GitLab, Gitea or Bitbucket provider',
		description:
			'Saves the OAuth application you created on the git server. Connect the provider afterwards to grant access.',
		operationId: 'createGitProvider',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: gitProviderSchema,
	})
	@RequiredOrganizationPermissions({ git_providers: ['write'] })
	@RequireFreshSession({ allowApiKeys: true })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.GIT_PROVIDER,
		targetIdFromResult: (result: GitProviderDto) => result?.id,
		requestMetadata: { body: providerAuditBody },
	})
	async createGitProvider(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: createGitProviderSchema }) input: CreateGitProviderDto
	): Promise<GitProviderDto> {
		return toGitProviderDto(
			await this.providers.create(authContext, input),
			authContext
		);
	}

	@Get('oauth-application')
	@ApiOperation({
		summary: 'Get the OAuth application settings',
		description:
			'Returns the redirect URL and the scopes to enter when you create an OAuth application on GitLab, Gitea or Bitbucket.',
		operationId: 'getGitOauthApplication',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: gitOauthApplicationSchema,
	})
	@RequiredOrganizationPermissions({ git_providers: ['read'] })
	getGitOauthApplication(): GitOauthApplicationDto {
		const { gitlab, gitea, bitbucket } = OAUTH_PROVIDER;
		return {
			redirectUri: this.urls.oauthCallback,
			scopes: {
				gitlab: [...gitlab.scopes],
				gitea: [...gitea.scopes],
				bitbucket: [...bitbucket.scopes],
			},
		};
	}

	@Post('github')
	@ApiOperation({
		summary: 'Start creating a GitHub App',
		description:
			'Returns the form to send to GitHub. GitHub then creates the app and returns to the dashboard; the provider exists once that is done.',
		operationId: 'createGithubApp',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: githubAppRegistrationSchema,
	})
	@AllowAuthMethods([AuthMethod.SESSION])
	@RequiredOrganizationPermissions({ git_providers: ['write'] })
	@RequireFreshSession()
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.GIT_PROVIDER,
		requestMetadata: { body: providerAuditBody },
	})
	createGithubApp(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: createGithubAppSchema }) input: CreateGithubAppDto
	): Promise<GithubAppRegistrationDto> {
		return this.connections.registerGithubApp(authContext, input);
	}

	@Get(':gitProviderId')
	@ApiOperation({
		summary: 'Get a git provider',
		operationId: 'getGitProvider',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: gitProviderSchema })
	@UseGuards(GitProviderAccessGuard)
	@RequiredOrganizationPermissions({ git_providers: ['read'] })
	async getGitProvider(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('gitProviderId') gitProviderId: string
	): Promise<GitProviderDto> {
		return toGitProviderDto(
			await this.providers.findOne(authContext, gitProviderId),
			authContext
		);
	}

	@Patch(':gitProviderId')
	@ApiOperation({
		summary: 'Update a git provider',
		description:
			'Changes the name, sharing, repository filter or OAuth application. New OAuth credentials disconnect the provider until you connect it again. The server address cannot change.',
		operationId: 'updateGitProvider',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: gitProviderSchema })
	@UseGuards(GitProviderAccessGuard)
	@RequiredOrganizationPermissions({ git_providers: ['write'] })
	@RequireFreshSession({ allowApiKeys: true })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.GIT_PROVIDER,
		targetIdFromRequest: (request) => request.params.gitProviderId,
		requestMetadata: { body: providerAuditBody },
	})
	async updateGitProvider(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('gitProviderId') gitProviderId: string,
		@Body({ schema: updateGitProviderSchema }) input: UpdateGitProviderDto
	): Promise<GitProviderDto> {
		return toGitProviderDto(
			await this.providers.update(authContext, gitProviderId, input),
			authContext
		);
	}

	@Delete(':gitProviderId')
	@ApiOperation({
		summary: 'Delete a git provider',
		description:
			'Fails while services deploy from the provider. The app or OAuth application on the git server stays until you delete it there.',
		operationId: 'deleteGitProvider',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Git provider deleted',
	})
	@UseGuards(GitProviderAccessGuard)
	@RequiredOrganizationPermissions({ git_providers: ['delete'] })
	@RequireFreshSession({ allowApiKeys: true })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.GIT_PROVIDER,
		targetIdFromRequest: (request) => request.params.gitProviderId,
	})
	deleteGitProvider(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('gitProviderId') gitProviderId: string
	): Promise<void> {
		return this.providers.remove(authContext, gitProviderId);
	}

	@Post(':gitProviderId/connect')
	@ApiOperation({
		summary: 'Connect a git provider',
		description:
			'Returns the page that grants Snapflow access: the installation page of a GitHub App, or the OAuth page of the other providers. The link works once, for ten minutes, in this session.',
		operationId: 'connectGitProvider',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: gitProviderConnectionSchema,
	})
	@AllowAuthMethods([AuthMethod.SESSION])
	@UseGuards(GitProviderAccessGuard)
	@RequiredOrganizationPermissions({ git_providers: ['write'] })
	@RequireFreshSession()
	@Audit({
		action: AuditAction.CONNECT,
		targetType: AuditTarget.GIT_PROVIDER,
		targetIdFromRequest: (request) => request.params.gitProviderId,
	})
	async connectGitProvider(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('gitProviderId') gitProviderId: string
	): Promise<GitProviderConnectionDto> {
		return {
			url: await this.connections.connect(authContext, gitProviderId),
		};
	}
}
