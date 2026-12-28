/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { GitProviderModule } from '../git-provider/git-provider.module';
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { ObjectStorageModule } from '../object-storage/object-storage.module';
import { OrganizationModule } from '../organization/organization.module';
import { ServiceModule } from '../service/service.module';
import { SshKeyModule } from '../ssh-key/ssh-key.module';
import { RepositoryBrowserController } from './controllers/repository-browser.controller';
import { RemoteRepositoryBrowseManager } from './managers/remote-repository-browse.manager';
import { GitLfsService } from './services/git-lfs.service';
import { GitSourceArchiveService } from './services/git-source-archive.service';
import { GitSourceCheckoutService } from './services/git-source-checkout.service';
import { GitSourceEditor } from './services/git-source-editor.service';
import { GitSourceRegistry } from './services/git-source-registry.service';
import { GitWorkspaceService } from './services/git-workspace.service';
import { RemoteRepositoryBrowseService } from './services/remote-repository-browse.service';
import { RepositoryBrowseCache } from './services/repository-browse-cache.service';
import { RepositoryBrowserService } from './services/repository-browser.service';
import { RepositoryReader } from './services/repository-reader.service';

@Module({
	imports: [
		AuthModule,
		EncryptionModule,
		GitProviderModule,
		ObjectStorageModule,
		OrganizationModule,
		RedisConnectionModule,
		ServiceModule,
		SshKeyModule,
	],
	controllers: [RepositoryBrowserController],
	providers: [
		GitLfsService,
		GitSourceArchiveService,
		GitSourceCheckoutService,
		GitSourceEditor,
		GitSourceRegistry,
		GitWorkspaceService,
		RemoteRepositoryBrowseManager,
		RemoteRepositoryBrowseService,
		RepositoryBrowseCache,
		RepositoryBrowserService,
		RepositoryReader,
	],
	exports: [
		GitSourceCheckoutService,
		GitSourceEditor,
		GitSourceRegistry,
		RemoteRepositoryBrowseManager,
		RepositoryBrowserService,
	],
})
export class GitSourceModule {}
