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
	Unique,
} from '@mikro-orm/decorators/legacy';
import {
	createdAtColumn,
	updatedAtColumn,
	uuidPrimaryKey,
} from '../../infra/database/utils/entity-columns.util';
import { Project } from '../../project/entities/project.entity';
import { Member } from './member.entity';

const uuidListColumn = (fieldName: string) =>
	({
		type: 'string[]',
		columnType: 'uuid[]',
		fieldName,
		nullable: true,
	}) as const;

@Entity({ tableName: 'member_access' })
@Unique({
	name: 'UQ_member_access_member_project',
	properties: ['memberId', 'projectId'],
})
@Index({ name: 'IDX_member_access_project', properties: ['projectId'] })
export class MemberAccess {
	[OptionalProps]?: 'createdAt' | 'updatedAt' | 'environmentIds' | 'serviceIds';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Member,
		mapToPk: true,
		joinColumn: 'memberId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_member_access_member',
	})
	memberId: string;

	@ManyToOne({
		entity: () => Project,
		mapToPk: true,
		joinColumn: 'projectId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_member_access_project',
	})
	projectId: string;

	@Property(uuidListColumn('environmentIds'))
	environmentIds: string[] | null = null;

	@Property(uuidListColumn('serviceIds'))
	serviceIds: string[] | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
