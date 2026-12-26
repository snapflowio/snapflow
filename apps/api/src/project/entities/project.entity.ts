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
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import {
	createdAtColumn,
	jsonColumn,
	textColumn,
	updatedAtColumn,
	uuidPrimaryKey,
} from '../../infra/database/utils/entity-columns.util';
import { Organization } from '../../organization/entities/organization.entity';
import { User } from '../../user/entities/user.entity';
import {
	DEFAULT_PLACEMENT_POLICY,
	type PlacementPolicy,
} from '../dto/fields/placement-policy.field';

@Entity({ tableName: 'project' })
@Index({
	name: 'IDX_project_organization_created',
	properties: ['organizationId', 'createdAt', 'id'],
})
export class Project {
	[OptionalProps]?:
		| 'createdAt'
		| 'updatedAt'
		| 'description'
		| 'encryptedEnv'
		| 'createdBy'
		| 'placementPolicy';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_project_organization',
	})
	organizationId: string;

	@Property(textColumn('name'))
	name: string;

	@Property({ ...textColumn('description'), nullable: true })
	description: string | null = null;

	@Property({ ...textColumn('encryptedEnv'), nullable: true })
	encryptedEnv: string | null = null;

	@Property({
		...jsonColumn('placementPolicy'),
		defaultRaw: `'${JSON.stringify(DEFAULT_PLACEMENT_POLICY)}'::jsonb`,
	})
	placementPolicy: PlacementPolicy = DEFAULT_PLACEMENT_POLICY;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'createdBy',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_project_created_by',
	})
	createdBy: string | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
