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
} from '@mikro-orm/decorators/legacy';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { User } from '../../../user/entities/user.entity';
import {
	SETTLEMENT_ALERT,
	SettlementAlertKind,
} from '../../constants/settlement-alert.constants';
import {
	integerColumn,
	textColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'settlement_alert' })
@Index({
	name: 'UQ_settlement_alert_open',
	expression:
		'create unique index "UQ_settlement_alert_open" on "settlement_alert" ("kind", "subject") where "acknowledgedAt" is null and "clearedAt" is null',
})
@Index({
	name: 'IDX_settlement_alert_closed',
	expression:
		'create index "IDX_settlement_alert_closed" on "settlement_alert" ((coalesce("acknowledgedAt", "clearedAt"))) where "acknowledgedAt" is not null or "clearedAt" is not null',
})
@Index({
	name: 'IDX_settlement_alert_raised',
	properties: ['raisedAt', 'id'],
})
@Check({
	name: 'CHK_settlement_alert_kind',
	expression: `"kind" in (${sqlValueList(SettlementAlertKind)})`,
})
@Check({
	name: 'CHK_settlement_alert_closed_once',
	expression:
		'("acknowledgedAt" is null or "clearedAt" is null) and ("acknowledgedAt" is not null or ("acknowledgedByUserId" is null and "acknowledgementNote" is null))',
})
@Check({
	name: 'CHK_settlement_alert_occurrences',
	expression: '"occurrences" >= 1 and "lastRaisedAt" >= "raisedAt"',
})
export class SettlementAlert {
	[OptionalProps]?:
		| 'id'
		| 'subject'
		| 'occurrences'
		| 'acknowledgedAt'
		| 'acknowledgedByUserId'
		| 'acknowledgementNote'
		| 'clearedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(varcharColumn('kind'))
	kind: SettlementAlertKind;

	@Property({
		...varcharColumn('subject'),
		default: SETTLEMENT_ALERT.NO_SUBJECT,
	})
	subject: string = SETTLEMENT_ALERT.NO_SUBJECT;

	@Property(textColumn('message'))
	message: string;

	@Property(timestampColumn('raisedAt'))
	raisedAt: Date;

	@Property(timestampColumn('lastRaisedAt'))
	lastRaisedAt: Date;

	@Property({ ...integerColumn('occurrences'), default: 1 })
	occurrences: number = 1;

	@Property({ ...timestampColumn('acknowledgedAt'), nullable: true })
	acknowledgedAt: Date | null = null;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'acknowledgedByUserId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_settlement_alert_acknowledged_by',
	})
	acknowledgedByUserId: string | null = null;

	@Property({ ...textColumn('acknowledgementNote'), nullable: true })
	acknowledgementNote: string | null = null;

	@Property({ ...timestampColumn('clearedAt'), nullable: true })
	clearedAt: Date | null = null;
}
