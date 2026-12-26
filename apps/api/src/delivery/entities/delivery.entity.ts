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
	Unique,
} from '@mikro-orm/decorators/legacy';
import {
	createdAtColumn,
	integerColumn,
	nullableColumn,
	timestampColumn,
	updatedAtColumn,
	uuidColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { NotificationChannel } from '../../notification-channel/entities/notification-channel.entity';
import { User } from '../../user/entities/user.entity';
import { WebhookEndpoint } from '../../webhook/entities/webhook-endpoint.entity';
import { DELIVERY_TARGET_COLUMN } from '../constants/delivery.constants';
import { DeliveryAttemptTrigger } from '../enums/delivery-attempt-trigger.enum';
import { DeliveryKind } from '../enums/delivery-kind.enum';
import { DeliveryStatus } from '../enums/delivery-status.enum';
import { DeliveryMessage } from './delivery-message.entity';

const TARGET_CHECK = Object.values(DeliveryKind)
	.map(
		(kind) =>
			`("kind" = '${kind}') = ("${DELIVERY_TARGET_COLUMN[kind]}" is not null)`
	)
	.join(' and ');

@Entity({ tableName: 'delivery' })
@Unique({
	name: 'UQ_delivery_message_endpoint',
	properties: ['messageId', 'endpointId'],
})
@Unique({
	name: 'UQ_delivery_message_channel',
	properties: ['messageId', 'channelId'],
})
@Unique({
	name: 'UQ_delivery_message_user',
	properties: ['messageId', 'userId'],
})
@Index({
	name: 'IDX_delivery_dispatch',
	expression: `create index "IDX_delivery_dispatch" on "delivery" ("kind", "nextAttemptAt") where "status" = '${DeliveryStatus.PENDING}'`,
})
@Index({
	name: 'IDX_delivery_endpoint_created',
	properties: ['endpointId', 'createdAt'],
	where: '"endpointId" is not null',
})
@Index({
	name: 'IDX_delivery_channel_created',
	properties: ['channelId', 'createdAt'],
	where: '"channelId" is not null',
})
@Index({
	name: 'IDX_delivery_user',
	properties: ['userId'],
	where: '"userId" is not null',
})
@Check({
	name: 'CHK_delivery_status',
	expression: `"status" in (${sqlValueList(DeliveryStatus)})`,
})
@Check({
	name: 'CHK_delivery_next_trigger',
	expression: `"nextTrigger" in (${sqlValueList(DeliveryAttemptTrigger)})`,
})
@Check({ name: 'CHK_delivery_attempts', expression: '"attempts" >= 0' })
@Check({ name: 'CHK_delivery_target', expression: TARGET_CHECK })
export class Delivery {
	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(varcharColumn('kind'))
	kind: DeliveryKind;

	@Property(uuidColumn('organizationId'))
	organizationId: string;

	@ManyToOne({
		entity: () => DeliveryMessage,
		mapToPk: true,
		joinColumn: 'messageId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_delivery_message',
	})
	messageId: string;

	@ManyToOne({
		entity: () => WebhookEndpoint,
		mapToPk: true,
		joinColumn: 'endpointId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_delivery_endpoint',
	})
	endpointId: string | null;

	@ManyToOne({
		entity: () => NotificationChannel,
		mapToPk: true,
		joinColumn: 'channelId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_delivery_channel',
	})
	channelId: string | null;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'userId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_delivery_user',
	})
	userId: string | null;

	@Property({ ...varcharColumn('status'), default: DeliveryStatus.PENDING })
	status: DeliveryStatus;

	@Property({ ...integerColumn('attempts'), default: 0 })
	attempts: number;

	@Property({
		...varcharColumn('nextTrigger'),
		default: DeliveryAttemptTrigger.SCHEDULED,
	})
	nextTrigger: DeliveryAttemptTrigger;

	@Property(nullableColumn(timestampColumn('nextAttemptAt')))
	nextAttemptAt: Date | null;

	@Property(nullableColumn(uuidColumn('lockId')))
	lockId: string | null;

	@Property(nullableColumn(timestampColumn('lockedUntil')))
	lockedUntil: Date | null;

	@Property(nullableColumn(timestampColumn('lastAttemptAt')))
	lastAttemptAt: Date | null;

	@Property(nullableColumn(integerColumn('lastResponseStatus')))
	lastResponseStatus: number | null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
