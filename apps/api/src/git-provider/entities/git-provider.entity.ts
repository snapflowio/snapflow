/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OptionalProps } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import {
	booleanColumn,
	createdAtColumn,
	nullableColumn,
	textArrayColumn,
	textColumn,
	timestampColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import { User } from '../../user/entities/user.entity';

@Entity({ tableName: 'git_provider' })
@Index({
	name: 'IDX_git_provider_organization_created',
	properties: ['organizationId', 'createdAt', 'id'],
})
@Check({
	name: 'CHK_git_provider_type',
	expression: `"type" in (${sqlValueList(GitProviderType)})`,
})
@Check({
	name: 'CHK_git_provider_tokens',
	expression: '("encryptedTokens" is null) = ("tokensExpireAt" is null)',
})
export class GitProvider {
	[OptionalProps]?:
		| 'createdAt'
		| 'updatedAt'
		| 'account'
		| 'accountId'
		| 'namespaces'
		| 'installationId'
		| 'appUrl'
		| 'installationUrl'
		| 'encryptedTokens'
		| 'tokensExpireAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_git_provider_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'createdBy',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_git_provider_created_by',
	})
	createdBy: string | null;

	@Property(varcharColumn('type'))
	type: GitProviderType;

	@Property(varcharColumn('name'))
	name: string;

	@Property(textColumn('url'))
	url: string;

	@Property({ ...booleanColumn('sharedWithOrganization'), default: false })
	sharedWithOrganization = false;

	@Property(textColumn('clientId'))
	clientId: string;

	@Property({ ...textColumn('encryptedCredentials'), hidden: true })
	encryptedCredentials: string;

	@Property(nullableColumn(textColumn('account')))
	account: string | null = null;

	@Property(nullableColumn(textColumn('accountId')))
	accountId: string | null = null;

	@Property(textArrayColumn('namespaces'))
	namespaces: string[] = [];

	@Property(nullableColumn(varcharColumn('installationId')))
	installationId: string | null = null;

	@Property(nullableColumn(textColumn('appUrl')))
	appUrl: string | null = null;

	@Property(nullableColumn(textColumn('installationUrl')))
	installationUrl: string | null = null;

	@Property({
		...nullableColumn(textColumn('encryptedTokens')),
		hidden: true,
	})
	encryptedTokens: string | null = null;

	@Property(nullableColumn(timestampColumn('tokensExpireAt')))
	tokensExpireAt: Date | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
