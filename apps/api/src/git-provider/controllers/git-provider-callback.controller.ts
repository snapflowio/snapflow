/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Controller,
	Get,
	HttpStatus,
	Query,
	Redirect,
	UseFilters,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	GIT_PROVIDER_ROUTE,
	GIT_PROVIDER_SETTINGS,
} from '../constants/git-provider.constants';
import {
	type GithubCreatedQuery,
	type GithubInstalledQuery,
	githubCreatedQuerySchema,
	githubInstalledQuerySchema,
	type OauthCallbackQuery,
	oauthCallbackQuerySchema,
} from '../dto/git-provider-callback.dto';
import { GitProviderCallbackFilter } from '../filters/git-provider-callback.filter';
import { GitConnectionService } from '../services/git-connection.service';
import { GitProviderUrlService } from '../services/git-provider-url.service';

interface CallbackRedirect {
	url: string;
	providerId: string | null;
}

const CONNECT_AUDIT = {
	action: AuditAction.CONNECT,
	targetType: AuditTarget.GIT_PROVIDER,
	targetIdFromResult: (result: CallbackRedirect) => result?.providerId,
};

@Controller(GIT_PROVIDER_ROUTE.CONTROLLER)
@ApiExcludeController()
@AllowAuthMethods([AuthMethod.SESSION])
@UseFilters(GitProviderCallbackFilter)
export class GitProviderCallbackController {
	constructor(
		private readonly connections: GitConnectionService,
		private readonly urls: GitProviderUrlService
	) {}

	@Get(GIT_PROVIDER_ROUTE.OAUTH_CALLBACK)
	@Redirect(undefined, HttpStatus.FOUND)
	@RequiredOrganizationPermissions({ git_providers: ['write'] })
	@Audit(CONNECT_AUDIT)
	async oauthAuthorized(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: oauthCallbackQuerySchema }) query: OauthCallbackQuery
	): Promise<CallbackRedirect> {
		const { id } = await this.connections.oauthAuthorized(authContext, query);
		return this.settings(id, GIT_PROVIDER_SETTINGS.CONNECTED_PARAM);
	}

	@Get(GIT_PROVIDER_ROUTE.GITHUB_CREATED)
	@Redirect(undefined, HttpStatus.FOUND)
	@RequiredOrganizationPermissions({ git_providers: ['write'] })
	@Audit({ ...CONNECT_AUDIT, action: AuditAction.CREATE })
	githubAppCreated(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: githubCreatedQuerySchema }) query: GithubCreatedQuery
	): Promise<CallbackRedirect> {
		return this.connections.githubAppCreated(authContext, query);
	}

	@Get(GIT_PROVIDER_ROUTE.GITHUB_INSTALLED)
	@Redirect(undefined, HttpStatus.FOUND)
	@RequiredOrganizationPermissions({ git_providers: ['write'] })
	@Audit(CONNECT_AUDIT)
	async githubAppInstalled(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: githubInstalledQuerySchema }) query: GithubInstalledQuery
	): Promise<CallbackRedirect> {
		const provider = await this.connections.githubAppInstalled(
			authContext,
			query
		);
		if (!provider) return { url: this.urls.settings({}), providerId: null };
		return this.settings(
			provider.id,
			provider.installationId
				? GIT_PROVIDER_SETTINGS.CONNECTED_PARAM
				: GIT_PROVIDER_SETTINGS.PENDING_PARAM
		);
	}

	private settings(providerId: string, parameter: string): CallbackRedirect {
		return { url: this.urls.settings({ [parameter]: providerId }), providerId };
	}
}
