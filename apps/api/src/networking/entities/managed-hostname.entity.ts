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
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import {
	createdAtColumn,
	integerColumn,
	nullableColumn,
	timestampColumn,
	uuidColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { NETWORKING_LIMITS } from '../constants/networking.constants';
import { ManagedHostnameKind } from '../enums/managed-hostname-kind.enum';

@Entity({ tableName: 'managed_hostname' })
@Check({
	name: 'CHK_managed_hostname_kind',
	expression: `"kind" in (${sqlValueList(ManagedHostnameKind)})`,
})
@Index({
	name: 'UQ_managed_hostname_dns_record',
	expression: `create unique index "UQ_managed_hostname_dns_record" on "managed_hostname" ("hostname") where "kind" = '${ManagedHostnameKind.DNS_RECORD}'`,
})
@Index({
	name: 'UQ_managed_hostname_custom',
	expression: `create unique index "UQ_managed_hostname_custom" on "managed_hostname" ("hostname", "organizationId") where "kind" = '${ManagedHostnameKind.CUSTOM_HOSTNAME}'`,
})
@Index({
	name: 'IDX_managed_hostname_target',
	properties: ['targetHost'],
})
export class ManagedHostname {
	[OptionalProps]?: 'targetHost' | 'attempt' | 'retryAt' | 'createdAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@Property(varcharColumn('kind'))
	kind: ManagedHostnameKind;

	@Property({
		type: 'string',
		columnType: `varchar(${NETWORKING_LIMITS.maximumHostnameLength})`,
		fieldName: 'hostname',
	})
	hostname: string;

	@Property(uuidColumn('organizationId'))
	organizationId: string;

	@Property({
		type: 'string',
		columnType: `varchar(${NETWORKING_LIMITS.maximumHostnameLength})`,
		fieldName: 'targetHost',
		nullable: true,
	})
	targetHost: string | null = null;

	@Property({ ...integerColumn('attempt'), default: 0 })
	attempt: number = 0;

	@Property(nullableColumn(timestampColumn('retryAt')))
	retryAt: Date | null = null;

	@Property(createdAtColumn)
	createdAt: Date;
}
