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
import {
	createdAtColumn,
	integerColumn,
	nullableColumn,
	textArrayColumn,
	textColumn,
	updatedAtColumn,
	uuidColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { ServiceRolloutStage } from '../enums/service-rollout-stage.enum';
import { ServiceRolloutStrategy } from '../enums/service-rollout-strategy.enum';
import { Service } from './service.entity';

@Entity({ tableName: 'service_rollout' })
@Unique({ name: 'UQ_service_rollout_service', properties: ['serviceId'] })
@Index({ name: 'IDX_service_rollout_stage', properties: ['stage'] })
@Check({
	name: 'CHK_service_rollout_stage',
	expression: `"stage" in (${sqlValueList(ServiceRolloutStage)})`,
})
@Check({
	name: 'CHK_service_rollout_strategy',
	expression: `"strategy" in (${sqlValueList(ServiceRolloutStrategy)})`,
})
export class ServiceRollout {
	[OptionalProps]?:
		| 'id'
		| 'createdAt'
		| 'updatedAt'
		| 'deploymentId'
		| 'machineId'
		| 'encryptedRelease'
		| 'encryptedPrevious'
		| 'dataBackupArtifactId'
		| 'failure'
		| 'recoveries';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Service,
		mapToPk: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_rollout_service',
	})
	serviceId: string;

	@Property(nullableColumn(uuidColumn('deploymentId')))
	deploymentId: string | null = null;

	@Property(nullableColumn(uuidColumn('machineId')))
	machineId: string | null = null;

	@Property(uuidColumn('holder'))
	holder: string;

	@Property(varcharColumn('stage'))
	stage: ServiceRolloutStage;

	@Property(varcharColumn('strategy'))
	strategy: ServiceRolloutStrategy;

	@Property(textArrayColumn('previousWorkloadIds'))
	previousWorkloadIds: string[];

	@Property(nullableColumn(textColumn('encryptedRelease')))
	encryptedRelease: string | null = null;

	@Property(nullableColumn(textColumn('encryptedPrevious')))
	encryptedPrevious: string | null = null;

	@Property(nullableColumn(uuidColumn('dataBackupArtifactId')))
	dataBackupArtifactId: string | null = null;

	@Property(nullableColumn(textColumn('failure')))
	failure: string | null = null;

	@Property({ ...integerColumn('recoveries'), default: 0 })
	recoveries = 0;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
