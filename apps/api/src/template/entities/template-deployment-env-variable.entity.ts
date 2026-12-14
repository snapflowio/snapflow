/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PrimaryKeyProp } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
} from '@mikro-orm/decorators/legacy';
import { Secret } from '../../secrets/entities/secret.entity';
import { TEMPLATE_COLUMN_LENGTHS } from '../constants/template.constants';
import { TEMPLATE_DATABASE_CHECK } from '../constants/template-database-check.constants';
import { TemplateDeployment } from './template-deployment.entity';

@Entity({ tableName: 'template_deployment_env_variable' })
@Index({
	name: 'IDX_template_deployment_env_variable_secret',
	properties: ['secretId'],
})
@Check({
	name: 'CHK_template_deployment_env_variable_value',
	expression: TEMPLATE_DATABASE_CHECK.envVariableValue,
})
export class TemplateDeploymentEnvVariable {
	[PrimaryKeyProp]?: ['deploymentId', 'name'];

	@ManyToOne({
		entity: () => TemplateDeployment,
		mapToPk: true,
		primary: true,
		joinColumn: 'deploymentId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_template_deployment_env_variable_deployment',
	})
	deploymentId: string;

	@PrimaryKey({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.envName})`,
	})
	name: string;

	@Property({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.envValue})`,
		nullable: true,
	})
	value: string | null = null;

	@ManyToOne({
		entity: () => Secret,
		mapToPk: true,
		joinColumn: 'secretId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_template_deployment_env_variable_secret',
	})
	secretId: string | null = null;
}
