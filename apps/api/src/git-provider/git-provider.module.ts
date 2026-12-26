/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { OrganizationModule } from '../organization/organization.module';
import { SshKeyModule } from '../ssh-key/ssh-key.module';
import { GitProviderController } from './controllers/git-provider.controller';
import { GitProviderCallbackController } from './controllers/git-provider-callback.controller';
import { GitRepositoryController } from './controllers/git-repository.controller';
import { GitProvider } from './entities/git-provider.entity';
import { BitbucketClient } from './services/clients/bitbucket.client';
import { BitbucketPullRequestClient } from './services/clients/bitbucket-pull-request.client';
import { GiteaClient } from './services/clients/gitea.client';
import { GiteaPullRequestClient } from './services/clients/gitea-pull-request.client';
import { GithubClient } from './services/clients/github.client';
import { GitlabClient } from './services/clients/gitlab.client';
import { GitlabPullRequestClient } from './services/clients/gitlab-pull-request.client';
import { GitCheckoutService } from './services/git-checkout.service';
import { GitConnectionService } from './services/git-connection.service';
import { GitHttpService } from './services/git-http.service';
import { GitOauthService } from './services/git-oauth.service';
import { GitProviderService } from './services/git-provider.service';
import { GitProviderCipher } from './services/git-provider-cipher.service';
import { GitProviderStateService } from './services/git-provider-state.service';
import { GitProviderUrlService } from './services/git-provider-url.service';
import { GitPullRequestService } from './services/git-pull-request.service';
import { GitReferenceService } from './services/git-reference.service';
import { GitRepositoryService } from './services/git-repository.service';
import { GitSshService } from './services/git-ssh.service';
import { GitTokenService } from './services/git-token.service';
import { GithubAppService } from './services/github-app.service';
import { GithubInstallationService } from './services/github-installation.service';
import { GithubPullRequestService } from './services/github-pull-request.service';
import { GithubRepositoryIdentityService } from './services/github-repository-identity.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([GitProvider]),
		AuditModule,
		EncryptionModule,
		OrganizationModule,
		RedisConnectionModule,
		SshKeyModule,
	],
	controllers: [
		GitProviderCallbackController,
		GitProviderController,
		GitRepositoryController,
	],
	providers: [
		BitbucketClient,
		BitbucketPullRequestClient,
		GitCheckoutService,
		GitConnectionService,
		GiteaClient,
		GiteaPullRequestClient,
		GitHttpService,
		GithubAppService,
		GithubClient,
		GithubInstallationService,
		GithubPullRequestService,
		GithubRepositoryIdentityService,
		GitlabClient,
		GitlabPullRequestClient,
		GitOauthService,
		GitProviderCipher,
		GitProviderService,
		GitProviderStateService,
		GitProviderUrlService,
		GitPullRequestService,
		GitReferenceService,
		GitRepositoryService,
		GitSshService,
		GitTokenService,
	],
	exports: [
		GitCheckoutService,
		GitHttpService,
		GithubAppService,
		GithubInstallationService,
		GithubRepositoryIdentityService,
		GitProviderService,
		GitPullRequestService,
		GitRepositoryService,
	],
})
export class GitProviderModule {}
