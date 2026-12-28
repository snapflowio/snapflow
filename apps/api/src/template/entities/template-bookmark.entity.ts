/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OptionalProps, PrimaryKeyProp } from '@mikro-orm/core';
import {
	Entity,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import {
	createdAtColumn,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { User } from '../../user/entities/user.entity';

@Entity({ tableName: 'template_bookmark' })
export class TemplateBookmark {
	[PrimaryKeyProp]?: ['userId', 'templateId'];
	[OptionalProps]?: 'createdAt';

	@ManyToOne({
		entity: () => User,
		primary: true,
		mapToPk: true,
		joinColumn: 'userId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_template_bookmark_user',
	})
	userId: string;

	@PrimaryKey(varcharColumn('templateId'))
	templateId: string;

	@Property(createdAtColumn)
	createdAt: Date;
}
