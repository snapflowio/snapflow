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
import {
	booleanColumn,
	createdAtColumn,
	nullableColumn,
	textColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import { User } from '../../user/entities/user.entity';
import { SupportAccessGrantKind } from '../enums/support-access-grant-kind.enum';

const userReference = (fieldName: string) =>
	({
		entity: () => User,
		mapToPk: true,
		joinColumn: fieldName,
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: `FK_support_access_grant_${fieldName}`,
	}) as const;

@Entity({ tableName: 'support_access_grant' })
@Index({
	name: 'IDX_support_access_grant_organization_expires',
	properties: ['organizationId', 'expiresAt'],
})
@Check({
	name: 'CHK_support_access_grant_kind',
	expression: `"kind" in (${sqlValueList(SupportAccessGrantKind)})`,
})
@Check({
	name: 'CHK_support_access_grant_kind_actors',
	expression: `("kind" = '${SupportAccessGrantKind.CUSTOMER}' and "requestedBy" is null and "notifyAfter" is null) or ("kind" = '${SupportAccessGrantKind.EMERGENCY}' and "grantedBy" is null and "notifyAfter" is not null)`,
})
export class SupportAccessGrant {
	[OptionalProps]?:
		| 'createdAt'
		| 'grantedBy'
		| 'requestedBy'
		| 'approvedBy'
		| 'approvedAt'
		| 'revokedBy'
		| 'revokedAt'
		| 'notifyAfter'
		| 'noticeWithheld';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_support_access_grant_organization',
	})
	organizationId: string;

	@Property(varcharColumn('kind'))
	kind: SupportAccessGrantKind;

	@Property(textColumn('reason'))
	reason: string;

	@ManyToOne(userReference('grantedBy'))
	grantedBy: string | null = null;

	@ManyToOne(userReference('requestedBy'))
	requestedBy: string | null = null;

	@ManyToOne(userReference('approvedBy'))
	approvedBy: string | null = null;

	@Property(nullableColumn(timestampColumn('approvedAt')))
	approvedAt: Date | null = null;

	@ManyToOne(userReference('revokedBy'))
	revokedBy: string | null = null;

	@Property(nullableColumn(timestampColumn('revokedAt')))
	revokedAt: Date | null = null;

	@Property(timestampColumn('expiresAt'))
	expiresAt: Date;

	@Property(nullableColumn(timestampColumn('notifyAfter')))
	notifyAfter: Date | null = null;

	@Property({ ...booleanColumn('noticeWithheld'), default: false })
	noticeWithheld: boolean = false;

	@Property(createdAtColumn)
	createdAt: Date;
}
