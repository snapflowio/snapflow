/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OptionalProps } from '@mikro-orm/core';
import { Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import {
	timestampColumn,
	uuidColumn,
} from '../../infra/database/utils/entity-columns.util';
import { amountColumn } from '../../settlement/utils/settlement-columns.util';

@Entity({ tableName: 'deleted_account' })
export class DeletedAccount {
	[OptionalProps]?: 'deletedAt' | 'forfeitedMicroUsd' | 'forfeitAcceptedAt';

	@PrimaryKey(uuidColumn('userId'))
	readonly userId: string;

	@Property({
		...timestampColumn('deletedAt'),
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	readonly deletedAt: Date;

	@Property({ ...amountColumn('forfeitedMicroUsd'), nullable: true })
	forfeitedMicroUsd: string | null = null;

	@Property({ ...timestampColumn('forfeitAcceptedAt'), nullable: true })
	forfeitAcceptedAt: Date | null = null;
}
