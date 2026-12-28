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
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import { SanctionsListSource as SanctionsListSourceName } from '../../enums/sanctions/sanctions-list-source.enum';
import {
	integerColumn,
	textColumn,
	timestampColumn,
	varcharColumn,
} from '../../utils/settlement-columns.util';

@Entity({ tableName: 'sanctions_list_source' })
@Check({
	name: 'CHK_sanctions_list_source_source',
	expression: `"source" in (${sqlValueList(SanctionsListSourceName)})`,
})
@Check({
	name: 'CHK_sanctions_list_source_held',
	expression:
		'("heldVersion" is null) = ("heldReason" is null) and ("heldVersion" is null) = ("heldAt" is null) and ("heldVersion" is null) = ("heldDigest" is null)',
})
export class SanctionsListSource {
	[OptionalProps]?:
		| 'contentDigest'
		| 'rescreenedAt'
		| 'heldVersion'
		| 'heldDigest'
		| 'heldReason'
		| 'heldAt'
		| 'approvedVersion'
		| 'approvedDigest'
		| 'approvedByUserId';

	@PrimaryKey(varcharColumn('source'))
	source: SanctionsListSourceName;

	@Property(textColumn('version'))
	version: string;

	@Property(timestampColumn('publishedAt'))
	publishedAt: Date;

	@Property(integerColumn('recordCount'))
	recordCount: number;

	@Property(integerColumn('partyCount'))
	partyCount: number;

	@Property(integerColumn('addressCount'))
	addressCount: number;

	@Property(timestampColumn('syncedAt'))
	syncedAt: Date;

	@Property({ ...varcharColumn('contentDigest'), nullable: true })
	contentDigest: string | null = null;

	@Property(timestampColumn('changedAt'))
	changedAt: Date;

	@Property({ ...timestampColumn('rescreenedAt'), nullable: true })
	rescreenedAt: Date | null = null;

	@Property({ ...textColumn('heldVersion'), nullable: true })
	heldVersion: string | null = null;

	@Property({ ...varcharColumn('heldDigest'), nullable: true })
	heldDigest: string | null = null;

	@Property({ ...textColumn('heldReason'), nullable: true })
	heldReason: string | null = null;

	@Property({ ...timestampColumn('heldAt'), nullable: true })
	heldAt: Date | null = null;

	@Property({ ...textColumn('approvedVersion'), nullable: true })
	approvedVersion: string | null = null;

	@Property({ ...varcharColumn('approvedDigest'), nullable: true })
	approvedDigest: string | null = null;

	@Property({
		type: 'uuid',
		columnType: 'uuid',
		fieldName: 'approvedByUserId',
		nullable: true,
	})
	approvedByUserId: string | null = null;
}
