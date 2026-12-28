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
import { Service } from './service.entity';

@Entity({ tableName: 'service_tag' })
@Unique({ name: 'UQ_service_tag', properties: ['serviceId', 'tagId'] })
@Index({ name: 'IDX_service_tag_tag', properties: ['tagId'] })
export class ServiceTag {
	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Service,
		mapToPk: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_tag_service',
	})
	serviceId: string;

	@ManyToOne({
		entity: () => Tag,
		mapToPk: true,
		joinColumn: 'tagId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_tag_tag',
	})
	tagId: string;
}
