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
	Property,
} from '@mikro-orm/decorators/legacy';
import {
	createdAtColumn,
	nullableColumn,
	timestampColumn,
	updatedAtColumn,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import { TaxProfileStatus } from '../enums/tax-profile-status.enum';

@Entity({ tableName: 'host_tax_profile' })
@Check({
	name: 'CHK_host_tax_profile_status',
	expression: `"status" in (${sqlValueList(TaxProfileStatus)})`,
})
export class HostTaxProfile {
	[OptionalProps]?: 'requestedAt' | 'createdAt' | 'updatedAt';

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		primary: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_host_tax_profile_organization',
	})
	organizationId: string;

	@Property(varcharColumn('status'))
	status: TaxProfileStatus;

	@Property(nullableColumn(timestampColumn('requestedAt')))
	requestedAt: Date | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
