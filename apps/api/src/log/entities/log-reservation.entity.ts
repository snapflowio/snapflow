/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BigIntType } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Index,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import { timestampColumn } from '../../infra/database/utils/entity-columns.util';

@Entity({ tableName: 'log_reservation' })
@Check({ name: 'CHK_log_reservation_bytes', expression: '"bytes" >= 0' })
@Index({ name: 'IDX_log_reservation_expires_at', properties: ['expiresAt'] })
export class LogReservation {
	@PrimaryKey({ type: 'string', columnType: 'varchar', fieldName: 'objectKey' })
	objectKey: string;

	@Property({
		type: new BigIntType('number'),
		columnType: 'bigint',
		fieldName: 'bytes',
	})
	bytes: number;

	@Property(timestampColumn('expiresAt'))
	expiresAt: Date;
}
