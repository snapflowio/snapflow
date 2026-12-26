/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Unique,
} from '@mikro-orm/decorators/legacy';
import { uuidPrimaryKey } from '../../infra/database/utils/entity-columns.util';
import { Tag } from '../../tag/entities/tag.entity';
import { Project } from './project.entity';

@Entity({ tableName: 'project_tag' })
@Unique({ name: 'UQ_project_tag', properties: ['projectId', 'tagId'] })
@Index({ name: 'IDX_project_tag_tag', properties: ['tagId'] })
export class ProjectTag {
	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Project,
		mapToPk: true,
		joinColumn: 'projectId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_project_tag_project',
	})
	projectId: string;

	@ManyToOne({
		entity: () => Tag,
		mapToPk: true,
		joinColumn: 'tagId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_project_tag_tag',
	})
	tagId: string;
}
