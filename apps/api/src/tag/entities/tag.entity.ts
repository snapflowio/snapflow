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
	Entity,
	ManyToOne,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import {
	createdAtColumn,
	textColumn,
	uuidPrimaryKey,
} from '../../infra/database/utils/entity-columns.util';
import { Organization } from '../../organization/entities/organization.entity';

@Entity({ tableName: 'tag' })
@Unique({
	name: 'UQ_tag_organization_name',
	properties: ['organizationId', 'name'],
})
export class Tag {
	[OptionalProps]?: 'createdAt' | 'color';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_tag_organization',
	})
	organizationId: string;

	@Property(textColumn('name'))
	name: string;

	@Property({ ...textColumn('color'), nullable: true })
	color: string | null = null;

	@Property(createdAtColumn)
	createdAt: Date;
}
