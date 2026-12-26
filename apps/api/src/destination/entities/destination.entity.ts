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
import {
	booleanColumn,
	createdAtColumn,
	nullableColumn,
	textColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { Organization } from '../../organization/entities/organization.entity';

@Entity({ tableName: 'destination' })
@Index({
	name: 'IDX_destination_organization_created',
	properties: ['organizationId', 'createdAt', 'id'],
})
@Check({
	name: 'CHK_destination_encryption_key',
	expression:
		'("encryptedEncryptionKey" is null) = ("encryptionRecipient" is null)',
})
@Check({
	name: 'CHK_destination_encryption',
	expression: 'not "encryptionEnabled" or "encryptionRecipient" is not null',
})
export class Destination {
	[OptionalProps]?:
		| 'createdAt'
		| 'updatedAt'
		| 'encryptionEnabled'
		| 'encryptionRecipient'
		| 'encryptedEncryptionKey';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_destination_organization',
	})
	organizationId: string;

	@Property(varcharColumn('name'))
	name: string;

	@Property(textColumn('endpoint'))
	endpoint: string;

	@Property(varcharColumn('region'))
	region: string;

	@Property(varcharColumn('bucket'))
	bucket: string;

	@Property({ ...textColumn('encryptedCredentials'), hidden: true })
	encryptedCredentials: string;

	@Property({ ...booleanColumn('encryptionEnabled'), default: false })
	encryptionEnabled = false;

	@Property(nullableColumn(textColumn('encryptionRecipient')))
	encryptionRecipient: string | null = null;

	@Property({
		...nullableColumn(textColumn('encryptedEncryptionKey')),
		hidden: true,
	})
	encryptedEncryptionKey: string | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
