/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, Logger } from '@nestjs/common';
import type { OrganizationPermissions } from '@snapflow/organization-access';
import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import {
	GitRemoteProtocol,
	parseGitRemote,
} from '@snapflow/schemas/git-provider/utils/git-remote.util';
import { TriggerType } from '@snapflow/schemas/service/enums/trigger-type.enum';
import { OrganizationAccessService } from '../../auth/services/organization-access.service';
import { AccessDeniedException } from '../../common/exceptions/access-denied.exception';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { errorMessage } from '../../common/utils/error/error.util';
import type { GitProvider } from '../../git-provider/entities/git-provider.entity';
import { GIT_PROVIDER_ERRORS } from '../../git-provider/exceptions/git-provider.exception';
import { GitProviderService } from '../../git-provider/services/git-provider.service';
import { GitRepositoryService } from '../../git-provider/services/git-repository.service';
import { repositoryNameParts } from '../../git-provider/utils/git-namespace.util';
import { SshKeyService } from '../../ssh-key/services/ssh-key.service';
import { PROVIDER_COLUMNS } from '../constants/git-source.constants';
import type {
	SaveGitProviderSource,
	SaveGitSource,
} from '../dto/git-source.dto';
import type { GitSourcedService } from '../entities/git-sourced-service.entity';
import { GIT_SOURCE_ERRORS } from '../exceptions/git-source.exception';
import { activeGitSource, tracksSameBranch } from '../utils/git-source.util';

const SSH_KEYS_READ: OrganizationPermissions = { ssh_keys: ['read'] };

export type GitSourceChange = (sourced: GitSourcedService) => void;

@Injectable()
export class GitSourceEditor {
	private readonly logger = new Logger(GitSourceEditor.name);

	constructor(
		private readonly gitProviders: GitProviderService,
		private readonly repositories: GitRepositoryService,
		private readonly sshKeys: SshKeyService,
		private readonly organizationAccess: OrganizationAccessService
	) {}

	async provider(
		authContext: OrganizationAuthContext,
		type: GitProviderType,
		input: SaveGitProviderSource
	): Promise<GitSourceChange> {
		const provider = await this.gitProviders.findOne(
			authContext,
			input.gitProviderId
		);
		if (provider.type !== type) throw GIT_SOURCE_ERRORS.providerMismatch(type);
		const columns = PROVIDER_COLUMNS[type];
		const { owner, name } = repositoryNameParts(input.repository);
		const githubRepositoryId =
			type === GitProviderType.GITHUB
				? await this.githubRepositoryId(provider, input.repository)
				: null;
		return (sourced) => {
			if (type === GitProviderType.GITHUB) {
				sourced.githubRepositoryId = githubRepositoryId;
			}
			sourced[columns.providerId] = provider.id;
			sourced[columns.owner] = owner;
			sourced[columns.repository] = name;
			sourced[columns.branch] = input.branch;
			applyCheckoutOptions(sourced, input);
		};
	}

	async remote(
		authContext: OrganizationAuthContext,
		input: SaveGitSource
	): Promise<GitSourceChange> {
		const sshKeyId = await this.usableSshKeyId(authContext, input);
		return (sourced) => {
			sourced.customGitUrl = input.url;
			sourced.customGitBranch = input.branch;
			sourced.customGitSshKeyId = sshKeyId;
			applyCheckoutOptions(sourced, input);
		};
	}

	private async githubRepositoryId(
		provider: GitProvider,
		repository: string
	): Promise<string | null> {
		try {
			return await this.repositories.githubRepositoryId(provider, repository);
		} catch (error) {
			this.logger.warn(
				`Could not read the id of ${repository} from git provider ${provider.id}, so the next push finds it by name: ${errorMessage(error)}`
			);
			return null;
		}
	}

	private async usableSshKeyId(
		authContext: OrganizationAuthContext,
		{ url, sshKeyId }: SaveGitSource
	): Promise<string | null> {
		if (parseGitRemote(url)?.protocol !== GitRemoteProtocol.SSH) return null;
		if (!sshKeyId) throw GIT_PROVIDER_ERRORS.sshKeyRequired();
		if (
			!(await this.organizationAccess.grantsAllToContext(
				authContext,
				SSH_KEYS_READ
			))
		) {
			throw new AccessDeniedException();
		}
		return (await this.sshKeys.findOne(authContext.organizationId, sshKeyId))
			.id;
	}
}

export function disconnectGit(sourced: GitSourcedService): void {
	for (const columns of Object.values(PROVIDER_COLUMNS)) {
		sourced[columns.providerId] = null;
		sourced[columns.owner] = null;
		sourced[columns.repository] = null;
		sourced[columns.branch] = null;
	}
	sourced.githubRepositoryId = null;
	sourced.customGitUrl = null;
	sourced.customGitBranch = null;
	sourced.customGitSshKeyId = null;
	sourced.enableSubmodules = false;
	sourced.enableLfs = false;
	sourced.watchPaths = null;
	sourced.triggerType = TriggerType.PUSH;
}

export function changeSource(
	sourced: GitSourcedService,
	apply: () => void
): void {
	const previous = activeGitSource(sourced);
	apply();
	if (!tracksSameBranch(previous, activeGitSource(sourced))) {
		sourced.lastSourceRevision = null;
	}
}

function applyCheckoutOptions(
	sourced: GitSourcedService,
	{
		enableSubmodules,
		enableLfs,
		watchPaths,
	}: Pick<SaveGitSource, 'enableSubmodules' | 'enableLfs' | 'watchPaths'>
): void {
	sourced.enableSubmodules = enableSubmodules;
	sourced.enableLfs = enableLfs;
	sourced.watchPaths = watchPaths?.length ? watchPaths : null;
}
