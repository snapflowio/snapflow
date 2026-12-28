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
	jsonColumn,
	textColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import { DeliveryKind } from '../enums/delivery-kind.enum';
import type {
	DeliveryMessageOf,
	DeliveryMessageTypes,
} from '../types/delivery.types';

@Entity({ tableName: 'delivery_message' })
@Unique({
	name: 'UQ_delivery_message_deduplication_key',
	properties: ['kind', 'organizationId', 'deduplicationKey'],
})
@Index({ name: 'IDX_delivery_message_created', properties: ['createdAt'] })
@Check({
	name: 'CHK_delivery_message_kind',
	expression: `"kind" in (${sqlValueList(DeliveryKind)})`,
})
export class DeliveryMessage {
	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(varcharColumn('kind'))
	kind: DeliveryKind;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_delivery_message_organization',
	})
	organizationId: string;

	@Property(varcharColumn('type'))
	type: DeliveryMessageTypes[DeliveryKind];

	@Property(jsonColumn('payload'))
	payload: unknown;

	@Property(textColumn('deduplicationKey'))
	deduplicationKey: string;

	@Property(createdAtColumn)
	createdAt: Date;

	isOfKind<Kind extends DeliveryKind>(
		kind: Kind
	): this is DeliveryMessageOf<Kind> {
		return this.kind === kind;
	}
}
