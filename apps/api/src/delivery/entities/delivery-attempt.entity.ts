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
	booleanColumn,
	createdAtColumn,
	integerColumn,
	nullableColumn,
	textColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { DeliveryAttemptTrigger } from '../enums/delivery-attempt-trigger.enum';
import { Delivery } from './delivery.entity';

@Entity({ tableName: 'delivery_attempt' })
@Index({
	name: 'IDX_delivery_attempt_delivery_created',
	properties: ['deliveryId', 'createdAt'],
})
@Check({
	name: 'CHK_delivery_attempt_trigger',
	expression: `"trigger" in (${sqlValueList(DeliveryAttemptTrigger)})`,
})
@Check({
	name: 'CHK_delivery_attempt_duration',
	expression: '"durationMilliseconds" >= 0',
})
export class DeliveryAttempt {
	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Delivery,
		mapToPk: true,
		joinColumn: 'deliveryId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_delivery_attempt_delivery',
	})
	deliveryId: string;

	@Property(varcharColumn('trigger'))
	trigger: DeliveryAttemptTrigger;

	@Property(booleanColumn('succeeded'))
	succeeded: boolean;

	@Property(nullableColumn(integerColumn('responseStatus')))
	responseStatus: number | null;

	@Property(nullableColumn(textColumn('responseBody')))
	responseBody: string | null;

	@Property(nullableColumn(textColumn('error')))
	error: string | null;

	@Property(integerColumn('durationMilliseconds'))
	durationMilliseconds: number;

	@Property(createdAtColumn)
	createdAt: Date;
}
