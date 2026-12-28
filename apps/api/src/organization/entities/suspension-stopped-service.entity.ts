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
import {
	integerColumn,
	timestampColumn,
	uuidPrimaryKey,
} from '../../infra/database/utils/entity-columns.util';
import { Service } from '../../service/entities/service.entity';
import { Organization } from './organization.entity';

@Entity({ tableName: 'suspension_stopped_service' })
@Unique({
	name: 'UQ_suspension_stopped_service_service',
	properties: ['serviceId'],
})
@Index({
	name: 'IDX_suspension_stopped_service_organization',
	properties: ['organizationId'],
})
@Check({
	name: 'CHK_suspension_stopped_service_attempts',
	expression: '"restoreAttempts" >= 0',
})
export class SuspensionStoppedService {
	[OptionalProps]?: 'id' | 'restoreAttempts';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_suspension_stopped_service_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => Service,
		mapToPk: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_suspension_stopped_service_service',
	})
	serviceId: string;

	@Property(timestampColumn('stoppedAt'))
	stoppedAt: Date;

	@Property({ ...integerColumn('restoreAttempts'), default: 0 })
	restoreAttempts: number = 0;
}
