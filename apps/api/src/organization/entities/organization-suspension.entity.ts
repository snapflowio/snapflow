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
	ManyToOne,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import {
	integerColumn,
	nullableColumn,
	timestampColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { OrganizationSuspensionKind } from '../enums/organization-suspension-kind.enum';
import { Organization } from './organization.entity';

@Entity({ tableName: 'organization_suspension' })
@Unique({
	name: 'UQ_organization_suspension_kind',
	properties: ['organizationId', 'kind'],
})
@Check({
	name: 'CHK_organization_suspension_kind',
	expression: `"kind" in (${sqlValueList(OrganizationSuspensionKind)})`,
})
@Check({
	name: 'CHK_organization_suspension_grace',
	expression: '"cleanupGracePeriodHours" >= 0',
})
export class OrganizationSuspension {
	[OptionalProps]?: 'id';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_organization_suspension_organization',
	})
	organizationId: string;

	@Property(varcharColumn('kind'))
	kind: OrganizationSuspensionKind;

	@Property(nullableColumn(varcharColumn('reason')))
	reason: string | null;

	@Property(timestampColumn('suspendedAt'))
	suspendedAt: Date;

	@Property(nullableColumn(timestampColumn('suspendedUntil')))
	suspendedUntil: Date | null;

	@Property(integerColumn('cleanupGracePeriodHours'))
	cleanupGracePeriodHours: number;
}
