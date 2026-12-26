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
	Unique,
} from '@mikro-orm/decorators/legacy';
import { RollbackState } from '@snapflow/schemas/deployment/enums/rollback-state.enum';
import {
	createdAtColumn,
	integerColumn,
	jsonColumn,
	nullableColumn,
	textColumn,
	timestampColumn,
	uuidColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import { Service } from '../../service/entities/service.entity';
import { Deployment } from './deployment.entity';

@Entity({ tableName: 'rollback' })
@Unique({
	name: 'UQ_rollback_service_version',
	properties: ['serviceId', 'version'],
})
@Index({
	name: 'IDX_rollback_deployment',
	properties: ['deploymentId'],
	where: '"deploymentId" is not null',
})
@Index({ name: 'IDX_rollback_organization', properties: ['organizationId'] })
@Index({
	name: 'IDX_rollback_copying',
	properties: ['copyCheckedAt', 'createdAt'],
	where: `"state" = '${RollbackState.COPYING}' and "removedAt" is null`,
})
@Index({ name: 'IDX_rollback_removed', properties: ['removedAt', 'id'] })
@Check({
	name: 'CHK_rollback_state',
	expression: `"state" in (${sqlValueList(RollbackState)})`,
})
@Check({ name: 'CHK_rollback_version', expression: '"version" > 0' })
export class Rollback {
	[OptionalProps]?:
		| 'copyCheckedAt'
		| 'createdAt'
		| 'deploymentId'
		| 'encryptedConfig'
		| 'removedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_rollback_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => Service,
		mapToPk: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_rollback_service',
	})
	serviceId: string | null;

	@Property(integerColumn('version'))
	version: number;

	@ManyToOne({
		entity: () => Deployment,
		mapToPk: true,
		joinColumn: 'deploymentId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_rollback_deployment',
	})
	deploymentId: string | null = null;

	@Property(uuidColumn('versionId'))
	versionId: string;

	@Property(varcharColumn('state'))
	state: RollbackState;

	@Property(jsonColumn('images'))
	images: Record<string, string>;

	@Property(jsonColumn('imageSizesGiB'))
	imageSizesGiB: Record<string, number>;

	@Property(nullableColumn(textColumn('encryptedConfig')))
	encryptedConfig: string | null = null;

	@Property(nullableColumn(timestampColumn('copyCheckedAt')))
	copyCheckedAt: Date | null = null;

	@Property(nullableColumn(timestampColumn('removedAt')))
	removedAt: Date | null = null;

	@Property(createdAtColumn)
	createdAt: Date;
}
