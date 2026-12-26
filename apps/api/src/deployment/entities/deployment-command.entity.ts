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
	nullableColumn,
	textColumn,
	timestampColumn,
	uuidColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { DeploymentCommandOutcome } from '../enums/deployment-command-outcome.enum';
import { DeploymentCommandPhase } from '../enums/deployment-command-phase.enum';
import { Deployment } from './deployment.entity';

@Entity({ tableName: 'deployment_command' })
@Unique({
	name: 'UQ_deployment_command_phase',
	properties: ['deploymentId', 'phase'],
})
@Index({
	name: 'IDX_deployment_command_machine_job',
	properties: ['machineJobId'],
})
@Check({
	name: 'CHK_deployment_command_phase',
	expression: `"phase" in (${sqlValueList(DeploymentCommandPhase)})`,
})
@Check({
	name: 'CHK_deployment_command_outcome',
	expression: `"outcome" is null or "outcome" in (${sqlValueList(DeploymentCommandOutcome)})`,
})
@Check({
	name: 'CHK_deployment_command_finished',
	expression: '("outcome" is null) = ("finishedAt" is null)',
})
export class DeploymentCommand {
	[OptionalProps]?: 'id' | 'outcome' | 'failure' | 'finishedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Deployment,
		mapToPk: true,
		joinColumn: 'deploymentId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_deployment_command_deployment',
	})
	deploymentId: string;

	@Property(varcharColumn('phase'))
	phase: DeploymentCommandPhase;

	@Property(uuidColumn('machineJobId'))
	machineJobId: string;

	@Property(nullableColumn(varcharColumn('outcome')))
	outcome: DeploymentCommandOutcome | null = null;

	@Property(nullableColumn(textColumn('failure')))
	failure: string | null = null;

	@Property(timestampColumn('startedAt'))
	startedAt: Date;

	@Property(nullableColumn(timestampColumn('finishedAt')))
	finishedAt: Date | null = null;
}
