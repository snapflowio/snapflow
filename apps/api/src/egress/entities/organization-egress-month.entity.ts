/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DecimalType, PrimaryKeyProp } from '@mikro-orm/core';
import {
	Check,
	Entity,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import { timestampColumn } from '../../infra/database/utils/entity-columns.util';
import { MACHINE_USAGE_NUMERIC_PRECISION } from '../../machine/constants/machine-usage.constants';
import { Organization } from '../../organization/entities/organization.entity';

@Entity({ tableName: 'organization_egress_month' })
@Check({
	name: 'CHK_organization_egress_month_bytes',
	expression: '"egressBytes" >= 0',
})
export class OrganizationEgressMonth {
	[PrimaryKeyProp]?: ['organizationId', 'monthStartedAt'];

	@ManyToOne({
		entity: () => Organization,
		primary: true,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_organization_egress_month_organization',
	})
	organizationId: string;

	@PrimaryKey(timestampColumn('monthStartedAt'))
	monthStartedAt: Date;

	@Property({
		type: DecimalType,
		columnType: `numeric(${MACHINE_USAGE_NUMERIC_PRECISION.NETWORK_BYTES},0)`,
		runtimeType: 'string',
		fieldName: 'egressBytes',
	})
	egressBytes: string;
}
