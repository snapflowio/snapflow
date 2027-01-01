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
import { DeployTarget } from '@snapflow/schemas/environment/enums/deploy-target.enum';
import {
	booleanColumn,
	createdAtColumn,
	jsonColumn,
	textColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Machine } from '../../machine/entities/machine.entity';
import { Organization } from '../../organization/entities/organization.entity';
import { Project } from '../../project/entities/project.entity';
import { User } from '../../user/entities/user.entity';
import {
	DEFAULT_PLACEMENT_PREFERENCES,
	type PlacementPreferences,
} from '../dto/fields/placement-preferences.field';

@Entity({ tableName: 'environment' })
@Unique({
	name: 'UQ_environment_project_name',
	properties: ['projectId', 'name'],
})
@Index({
	name: 'UQ_environment_project_default',
	expression:
		'create unique index "UQ_environment_project_default" on "environment" ("projectId") where "isDefault"',
})
@Index({
	name: 'IDX_environment_organization',
	properties: ['organizationId'],
})
@Check({
	name: 'CHK_environment_deploy_target',
	expression: `"deployTarget" in (${sqlValueList(DeployTarget)}) and ("deployTarget" = '${DeployTarget.MACHINE}') = ("machineId" is not null)`,
})
export class Environment {
	[OptionalProps]?:
		| 'createdAt'
		| 'updatedAt'
		| 'description'
		| 'encryptedEnv'
		| 'isDefault'
		| 'deployTarget'
		| 'machineId'
		| 'acceptsContainerIsolation'
		| 'placement'
		| 'createdBy';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_environment_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => Project,
		mapToPk: true,
		joinColumn: 'projectId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_environment_project',
	})
	projectId: string;

	@Property(textColumn('name'))
	name: string;

	@Property({ ...textColumn('description'), nullable: true })
	description: string | null = null;

	@Property({ ...textColumn('encryptedEnv'), nullable: true })
	encryptedEnv: string | null = null;

	@Property({ ...booleanColumn('isDefault'), default: false })
	isDefault = false;

	@Property({ ...varcharColumn('deployTarget'), default: DeployTarget.AUTO })
	deployTarget: DeployTarget = DeployTarget.AUTO;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_environment_machine',
	})
	machineId: string | null = null;

	@Property({ ...booleanColumn('acceptsContainerIsolation'), default: false })
	acceptsContainerIsolation = false;

	@Property({
		...jsonColumn('placement'),
		defaultRaw: `'${JSON.stringify(DEFAULT_PLACEMENT_PREFERENCES)}'::jsonb`,
	})
	placement: PlacementPreferences = DEFAULT_PLACEMENT_PREFERENCES;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'createdBy',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_environment_created_by',
	})
	createdBy: string | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
