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
} from '@mikro-orm/decorators/legacy';
import {
	PLATFORM_PRINCIPAL_TYPE,
	type PlatformPrincipalType,
} from '../../common/types/platform-principal.types';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { SECRET_LIMITS } from '../../secrets/constants/secret.constants';
import { Secret } from '../../secrets/entities/secret.entity';
import { SecretVersion } from '../../secrets/entities/secret-version.entity';
import { Workload } from './workload.entity';

const platformPrincipalTypes = sqlValueList(PLATFORM_PRINCIPAL_TYPE);

@Entity({ tableName: 'workload_secret_binding' })
@Index({
	name: 'UQ_workload_secret_binding_environment',
	expression:
		'create unique index "UQ_workload_secret_binding_environment" on "workload_secret_binding" ("workloadId", "environmentName")',
})
@Index({
	name: 'IDX_workload_secret_binding_secret',
	expression:
		'create index "IDX_workload_secret_binding_secret" on "workload_secret_binding" ("secretId", "secretVersion")',
})
@Check({
	name: 'CHK_workload_secret_binding_version',
	expression: '"secretVersion" > 0',
})
@Check({
	name: 'CHK_workload_secret_binding_principal_type',
	expression: `"createdByPrincipalType" in (${platformPrincipalTypes})`,
})
export class WorkloadSecretBinding {
	@PrimaryKey({
		type: 'uuid',
		columnType: 'uuid',
		defaultRaw: 'gen_random_uuid()',
	})
	id: string;

	@Property({
		type: 'uuid',
		columnType: 'uuid',
		fieldName: 'organizationId',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => Workload,
		mapToPk: true,
		joinColumns: ['workloadId', 'organizationId'],
		referencedColumnNames: ['id', 'organizationId'],
		ownColumns: ['workloadId'],
		columnTypes: ['varchar', 'uuid'],
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_workload_secret_binding_workload',
	})
	workloadId: string;

	@Property({
		type: 'string',
		columnType: `varchar(${SECRET_LIMITS.ENVIRONMENT_NAME_MAX_LENGTH})`,
		fieldName: 'environmentName',
	})
	environmentName: string;

	@ManyToOne({
		entity: () => Secret,
		mapToPk: true,
		joinColumns: ['secretId', 'organizationId'],
		referencedColumnNames: ['id', 'organizationId'],
		ownColumns: ['secretId'],
		columnTypes: ['uuid', 'uuid'],
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_workload_secret_binding_secret',
	})
	secretId: string;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'secretVersion',
	})
	secretVersion: number;

	@ManyToOne({
		entity: () => SecretVersion,
		mapToPk: true,
		joinColumns: ['secretVersionId', 'organizationId', 'secretId'],
		referencedColumnNames: ['id', 'organizationId', 'secretId'],
		ownColumns: ['secretVersionId'],
		columnTypes: ['uuid', 'uuid', 'uuid'],
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_workload_secret_binding_version',
	})
	secretVersionId: string;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'createdByPrincipalType',
	})
	createdByPrincipalType: PlatformPrincipalType;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'createdByPrincipalId',
	})
	createdByPrincipalId: string;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'createdAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	createdAt: Date;
}
