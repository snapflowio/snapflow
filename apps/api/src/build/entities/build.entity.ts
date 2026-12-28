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
import { Deployment } from '../../deployment/entities/deployment.entity';
import {
	createdAtColumn,
	nullableColumn,
	textColumn,
	timestampColumn,
	updatedAtColumn,
	uuidColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import { Service } from '../../service/entities/service.entity';
import { BuildKind } from '../enums/build-kind.enum';
import { BuildStatus } from '../enums/build-status.enum';

@Entity({ tableName: 'build' })
@Unique({
	name: 'UQ_build_deployment_container',
	properties: ['deploymentId', 'containerName'],
})
@Index({ name: 'IDX_build_machine_job', properties: ['machineJobId'] })
@Index({
	name: 'IDX_build_service_created',
	properties: ['serviceId', 'createdAt', 'id'],
})
@Index({ name: 'IDX_build_status', properties: ['status', 'createdAt'] })
@Index({
	name: 'IDX_build_inputs',
	properties: ['serviceId', 'containerName', 'inputsDigest'],
})
@Check({
	name: 'CHK_build_kind',
	expression: `"kind" in (${sqlValueList(BuildKind)})`,
})
@Check({
	name: 'CHK_build_status',
	expression: `"status" in (${sqlValueList(BuildStatus)})`,
})
@Check({
	name: 'CHK_build_finished',
	expression: `("status" = '${BuildStatus.RUNNING}') = ("finishedAt" is null)`,
})
@Check({
	name: 'CHK_build_digest',
	expression: `("status" = '${BuildStatus.COMPLETED}') = ("digest" is not null)`,
})
export class Build {
	[OptionalProps]?:
		| 'id'
		| 'previewDeploymentId'
		| 'sourceUrl'
		| 'sourceRevision'
		| 'digest'
		| 'sizeGiB'
		| 'inputsDigest'
		| 'errorMessage'
		| 'finishedAt'
		| 'createdAt'
		| 'updatedAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_build_organization',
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
		foreignKeyName: 'FK_build_service',
	})
	serviceId: string | null;

	@Property(nullableColumn(uuidColumn('previewDeploymentId')))
	previewDeploymentId: string | null = null;

	@ManyToOne({
		entity: () => Deployment,
		mapToPk: true,
		joinColumn: 'deploymentId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_build_deployment',
	})
	deploymentId: string | null;

	@Property(varcharColumn('containerName'))
	containerName: string;

	@Property(varcharColumn('kind'))
	kind: BuildKind;

	@Property(varcharColumn('status'))
	status: BuildStatus;

	@Property(nullableColumn(textColumn('sourceUrl')))
	sourceUrl: string | null = null;

	@Property(nullableColumn(varcharColumn('sourceRevision')))
	sourceRevision: string | null = null;

	@Property(textColumn('repository'))
	repository: string;

	@Property(nullableColumn(varcharColumn('digest')))
	digest: string | null = null;

	@Property({
		type: 'double',
		columnType: 'double precision',
		fieldName: 'sizeGiB',
		nullable: true,
	})
	sizeGiB: number | null = null;

	@Property(nullableColumn(varcharColumn('inputsDigest')))
	inputsDigest: string | null = null;

	@Property(uuidColumn('workloadId'))
	workloadId: string;

	@Property(uuidColumn('machineJobId'))
	machineJobId: string;

	@Property(uuidColumn('machineId'))
	machineId: string;

	@Property(nullableColumn(textColumn('errorMessage')))
	errorMessage: string | null = null;

	@Property(timestampColumn('startedAt'))
	startedAt: Date;

	@Property(nullableColumn(timestampColumn('finishedAt')))
	finishedAt: Date | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
