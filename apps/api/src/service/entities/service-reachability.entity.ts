/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OptionalProps } from '@mikro-orm/core';
import { Entity, ManyToOne, Property } from '@mikro-orm/decorators/legacy';
import {
	integerColumn,
	nullableColumn,
	textColumn,
	timestampColumn,
	updatedAtColumn,
} from '../../infra/database/utils/entity-columns.util';
import { Service } from './service.entity';

@Entity({ tableName: 'service_reachability' })
export class ServiceReachability {
	[OptionalProps]?:
		| 'failures'
		| 'successes'
		| 'unreachableSince'
		| 'failure'
		| 'updatedAt';

	@ManyToOne({
		entity: () => Service,
		primary: true,
		mapToPk: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_reachability_service',
	})
	serviceId: string;

	@Property(textColumn('url'))
	url: string;

	@Property({ ...integerColumn('failures'), default: 0 })
	failures = 0;

	@Property({ ...integerColumn('successes'), default: 0 })
	successes = 0;

	@Property(nullableColumn(timestampColumn('unreachableSince')))
	unreachableSince: Date | null = null;

	@Property(nullableColumn(textColumn('failure')))
	failure: string | null = null;

	@Property(timestampColumn('checkedAt'))
	checkedAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
