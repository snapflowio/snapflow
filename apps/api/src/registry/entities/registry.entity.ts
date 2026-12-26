/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import {
	createdAtColumn,
	integerColumn,
	nullableColumn,
	textColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import { RegistryType } from '../enums/registry-type.enum';

@Entity({ tableName: 'registry' })
@Index({
	name: 'IDX_registry_organization_list',
	properties: ['organizationId', 'registryType', 'createdAt', 'id'],
})
@Check({
	name: 'CHK_registry_type',
	expression: `"registryType" in (${sqlValueList(RegistryType)})`,
})
export class Registry {
	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(varcharColumn('registryName'))
	registryName: string;

	@Property(varcharColumn('registryUrl'))
	registryUrl: string;

	@Property(varcharColumn('username'))
	username: string;

	@Property({
		...nullableColumn(textColumn('encryptedPassword')),
		hidden: true,
	})
	encryptedPassword: string | null = null;

	@Property({ ...integerColumn('passwordVersion'), default: 0 })
	passwordVersion = 0;

	@Property({ persist: false, hidden: true })
	password = '';

	@Property(nullableColumn(varcharColumn('imagePrefix')))
	imagePrefix: string | null = null;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		foreignKeyName: 'FK_registry_organization',
	})
	organizationId: string | null;

	@Property({ ...varcharColumn('registryType'), default: RegistryType.CLOUD })
	registryType: RegistryType;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
