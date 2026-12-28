/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Rel } from '@mikro-orm/core';
import {
	Entity,
	Index,
	ManyToOne,
	Property,
} from '@mikro-orm/decorators/legacy';
import { CancelPreviousDeployments } from '@snapflow/schemas/service/enums/cancel-previous-deployments.enum';
import { TriggerType } from '@snapflow/schemas/service/enums/trigger-type.enum';
import { GitProvider } from '../../git-provider/entities/git-provider.entity';
import {
	booleanColumn,
	nullableColumn,
	textArrayColumn,
	textColumn,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import type { Service } from '../../service/entities/service.entity';
import { SshKey } from '../../ssh-key/entities/ssh-key.entity';

@Entity({ abstract: true })
@Index({
	properties: ['githubProviderId'],
	where: '"githubProviderId" is not null',
})
@Index({
	properties: ['gitlabProviderId'],
	where: '"gitlabProviderId" is not null',
})
@Index({
	properties: ['bitbucketProviderId'],
	where: '"bitbucketProviderId" is not null',
})
@Index({
	properties: ['giteaProviderId'],
	where: '"giteaProviderId" is not null',
})
@Index({
	properties: ['customGitSshKeyId'],
	where: '"customGitSshKeyId" is not null',
})
export abstract class GitSourcedService {
	abstract service: Rel<Service>;

	abstract sourceType: string;

	@Property(nullableColumn(textColumn('repository')))
	repository: string | null = null;

	@Property(nullableColumn(textColumn('owner')))
	owner: string | null = null;

	@Property(nullableColumn(textColumn('branch')))
	branch: string | null = null;

	@ManyToOne({
		entity: () => GitProvider,
		mapToPk: true,
		joinColumn: 'githubProviderId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_git_source_github_provider',
	})
	githubProviderId: string | null = null;

	@Property(nullableColumn(textColumn('githubRepositoryId')))
	githubRepositoryId: string | null = null;

	@Property(nullableColumn(textColumn('gitlabRepository')))
	gitlabRepository: string | null = null;

	@Property(nullableColumn(textColumn('gitlabOwner')))
	gitlabOwner: string | null = null;

	@Property(nullableColumn(textColumn('gitlabBranch')))
	gitlabBranch: string | null = null;

	@ManyToOne({
		entity: () => GitProvider,
		mapToPk: true,
		joinColumn: 'gitlabProviderId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_git_source_gitlab_provider',
	})
	gitlabProviderId: string | null = null;

	@Property(nullableColumn(textColumn('bitbucketRepository')))
	bitbucketRepository: string | null = null;

	@Property(nullableColumn(textColumn('bitbucketOwner')))
	bitbucketOwner: string | null = null;

	@Property(nullableColumn(textColumn('bitbucketBranch')))
	bitbucketBranch: string | null = null;

	@ManyToOne({
		entity: () => GitProvider,
		mapToPk: true,
		joinColumn: 'bitbucketProviderId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_git_source_bitbucket_provider',
	})
	bitbucketProviderId: string | null = null;

	@Property(nullableColumn(textColumn('giteaRepository')))
	giteaRepository: string | null = null;

	@Property(nullableColumn(textColumn('giteaOwner')))
	giteaOwner: string | null = null;

	@Property(nullableColumn(textColumn('giteaBranch')))
	giteaBranch: string | null = null;

	@ManyToOne({
		entity: () => GitProvider,
		mapToPk: true,
		joinColumn: 'giteaProviderId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_git_source_gitea_provider',
	})
	giteaProviderId: string | null = null;

	@Property(nullableColumn(textColumn('customGitUrl')))
	customGitUrl: string | null = null;

	@Property(nullableColumn(textColumn('customGitBranch')))
	customGitBranch: string | null = null;

	@ManyToOne({
		entity: () => SshKey,
		mapToPk: true,
		joinColumn: 'customGitSshKeyId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_git_source_ssh_key',
	})
	customGitSshKeyId: string | null = null;

	@Property(nullableColumn(textArrayColumn('watchPaths')))
	watchPaths: string[] | null = null;

	@Property({ ...varcharColumn('triggerType'), default: TriggerType.PUSH })
	triggerType: TriggerType = TriggerType.PUSH;

	@Property({
		...varcharColumn('cancelPreviousDeployments'),
		default: CancelPreviousDeployments.QUEUED,
	})
	cancelPreviousDeployments: CancelPreviousDeployments =
		CancelPreviousDeployments.QUEUED;

	@Property({ ...booleanColumn('enableSubmodules'), default: false })
	enableSubmodules = false;

	@Property({ ...booleanColumn('enableLfs'), default: false })
	enableLfs = false;

	@Property(nullableColumn(textColumn('lastSourceRevision')))
	lastSourceRevision: string | null = null;
}
