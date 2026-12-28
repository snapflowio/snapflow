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
	Unique,
} from '@mikro-orm/decorators/legacy';
import { SshKeyType } from '@snapflow/schemas/ssh-key/enums/ssh-key-type.enum';
import {
	createdAtColumn,
	nullableColumn,
	textColumn,
	timestampColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';

@Entity({ tableName: 'ssh_key' })
@Index({
	name: 'IDX_ssh_key_organization_created',
	properties: ['organizationId', 'createdAt', 'id'],
})
@Unique({
	name: 'UQ_ssh_key_organization_fingerprint',
	properties: ['organizationId', 'fingerprint'],
})
@Check({
	name: 'CHK_ssh_key_type',
	expression: `"type" in (${sqlValueList(SshKeyType)})`,
})
export class SshKey {
	[OptionalProps]?: 'createdAt' | 'updatedAt' | 'description' | 'lastUsedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_ssh_key_organization',
	})
	organizationId: string;

	@Property(varcharColumn('name'))
	name: string;

	@Property(nullableColumn(textColumn('description')))
	description: string | null = null;

	@Property(varcharColumn('type'))
	type: SshKeyType;

	@Property(textColumn('publicKey'))
	publicKey: string;

	@Property(varcharColumn('fingerprint'))
	fingerprint: string;

	@Property({ ...textColumn('encryptedPrivateKey'), hidden: true })
	encryptedPrivateKey: string;

	@Property(nullableColumn(timestampColumn('lastUsedAt')))
	lastUsedAt: Date | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
