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
	Entity,
	ManyToOne,
	PrimaryKey,
	Unique,
} from '@mikro-orm/decorators/legacy';
import { Volume } from '../../volume/entities/volume.entity';
import { TEMPLATE_COLUMN_LENGTHS } from '../constants/template.constants';
import { TemplateDeployment } from './template-deployment.entity';

@Entity({ tableName: 'template_deployment_volume' })
@Unique({
	name: 'UQ_template_deployment_volume_volume',
	properties: ['volumeId'],
})
export class TemplateDeploymentVolume {
	[PrimaryKeyProp]?: ['deploymentId', 'name'];

	@ManyToOne({
		entity: () => TemplateDeployment,
		mapToPk: true,
		primary: true,
		joinColumn: 'deploymentId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_template_deployment_volume_deployment',
	})
	deploymentId: string;

	@PrimaryKey({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.identifier})`,
	})
	name: string;

	@ManyToOne({
		entity: () => Volume,
		mapToPk: true,
		joinColumn: 'volumeId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_template_deployment_volume_volume',
	})
	volumeId: string;
}
