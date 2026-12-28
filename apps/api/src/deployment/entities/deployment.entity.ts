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
} from '@mikro-orm/decorators/legacy';
import {
	DeploymentKind,
	QUEUED_DEPLOYMENT_KINDS,
} from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { DeploymentTrigger } from '@snapflow/schemas/deployment/enums/deployment-trigger.enum';
import { ApiKey } from '../../auth/entities/api-key.entity';
import {
	booleanColumn,
	createdAtColumn,
	integerColumn,
	nullableColumn,
	textColumn,
	timestampColumn,
	updatedAtColumn,
	uuidColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Machine } from '../../machine/entities/machine.entity';
import { Organization } from '../../organization/entities/organization.entity';
import { PreviewDeployment } from '../../preview-deployment/entities/preview-deployment.entity';
import { Schedule } from '../../schedule/entities/schedule.entity';
import { Service } from '../../service/entities/service.entity';
import { ServiceBackup } from '../../service-backup/entities/service-backup.entity';
import { VolumeArchive } from '../../volume-archive/entities/volume-archive.entity';
import {
	DEFAULT_DEPLOYMENT_DESCRIPTION,
	DEPLOYMENT_OWNER_COLUMN,
} from '../constants/deployment.constants';
import { Rollback } from './rollback.entity';

const OWNER_CHECK = [
	`num_nonnulls(${Object.values(DEPLOYMENT_OWNER_COLUMN)
		.map((column) => `"${column}"`)
		.join(', ')}) = 1`,
	...Object.entries(DEPLOYMENT_OWNER_COLUMN).map(
		([ownerKind, column]) =>
			`("ownerKind" = '${ownerKind}') = ("${column}" is not null)`
	),
].join(' and ');

@Entity({ tableName: 'deployment' })
@Index({
	name: 'IDX_deployment_queue',
	properties: ['status', 'queueGroup', 'createdAt', 'id'],
})
@Index({
	name: 'IDX_deployment_organization_created',
	properties: ['organizationId', 'createdAt', 'id'],
})
@Index({
	name: 'IDX_deployment_service_created',
	properties: ['serviceId', 'createdAt', 'id'],
})
@Index({
	name: 'IDX_deployment_preview_created',
	properties: ['previewDeploymentId', 'createdAt', 'id'],
})
@Index({
	name: 'IDX_deployment_service_backup_created',
	properties: ['serviceBackupId', 'createdAt', 'id'],
})
@Index({
	name: 'IDX_deployment_volume_archive_created',
	properties: ['volumeArchiveId', 'createdAt', 'id'],
})
@Index({
	name: 'IDX_deployment_schedule_created',
	properties: ['scheduleId', 'createdAt', 'id'],
})
@Index({
	name: 'IDX_deployment_machine_job',
	properties: ['machineJobId'],
})
@Index({
	name: 'IDX_deployment_rollback',
	properties: ['rollbackId'],
	where: '"rollbackId" is not null',
})
@Index({
	name: 'IDX_deployment_api_key',
	properties: ['apiKeyId'],
	where: '"apiKeyId" is not null',
})
@Index({
	name: 'IDX_deployment_machine_status',
	properties: ['machineId', 'status'],
})
@Index({
	name: 'IDX_deployment_status_lease',
	properties: ['status', 'leaseExpiresAt'],
})
@Check({
	name: 'CHK_deployment_kind',
	expression: `"kind" in (${sqlValueList(DeploymentKind)})`,
})
@Check({
	name: 'CHK_deployment_status',
	expression: `"status" in (${sqlValueList(DeploymentStatus)})`,
})
@Check({
	name: 'CHK_deployment_owner_kind',
	expression: `"ownerKind" in (${sqlValueList(DeploymentOwnerKind)})`,
})
@Check({ name: 'CHK_deployment_owner', expression: OWNER_CHECK })
@Check({
	name: 'CHK_deployment_trigger',
	expression: `("trigger" is not null) = ("kind" in (${sqlValueList(QUEUED_DEPLOYMENT_KINDS)})) and ("trigger" is null or "trigger" in (${sqlValueList(DeploymentTrigger)}))`,
})
@Check({
	name: 'CHK_deployment_queue_group',
	expression: `("queueGroup" is not null) = ("kind" in (${sqlValueList(QUEUED_DEPLOYMENT_KINDS)}))`,
})
@Check({
	name: 'CHK_deployment_lease',
	expression: `"status" <> '${DeploymentStatus.RUNNING}' or "queueGroup" is null or ("leaseOwner" is not null and "leaseExpiresAt" is not null)`,
})
export class Deployment {
	[OptionalProps]?:
		| 'createdAt'
		| 'updatedAt'
		| 'serviceId'
		| 'previewDeploymentId'
		| 'serviceBackupId'
		| 'volumeArchiveId'
		| 'scheduleId'
		| 'queueGroup'
		| 'trigger'
		| 'triggeredBy'
		| 'apiKeyId'
		| 'sourceCommit'
		| 'description'
		| 'freshVolumes'
		| 'leaseOwner'
		| 'leaseExpiresAt'
		| 'attempts'
		| 'machineJobId'
		| 'buildId'
		| 'rollbackId'
		| 'machineId'
		| 'startedAt'
		| 'rolloutStartedAt'
		| 'finishedAt'
		| 'errorMessage';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_deployment_organization',
	})
	organizationId: string;

	@Property(varcharColumn('kind'))
	kind: DeploymentKind;

	@Property(varcharColumn('ownerKind'))
	ownerKind: DeploymentOwnerKind;

	@ManyToOne({
		entity: () => Service,
		mapToPk: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_deployment_service',
	})
	serviceId: string | null = null;

	@ManyToOne({
		entity: () => PreviewDeployment,
		mapToPk: true,
		joinColumn: 'previewDeploymentId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_deployment_preview_deployment',
	})
	previewDeploymentId: string | null = null;

	@ManyToOne({
		entity: () => ServiceBackup,
		mapToPk: true,
		joinColumn: 'serviceBackupId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_deployment_service_backup',
	})
	serviceBackupId: string | null = null;

	@ManyToOne({
		entity: () => VolumeArchive,
		mapToPk: true,
		joinColumn: 'volumeArchiveId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_deployment_volume_archive',
	})
	volumeArchiveId: string | null = null;

	@ManyToOne({
		entity: () => Schedule,
		mapToPk: true,
		joinColumn: 'scheduleId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_deployment_schedule',
	})
	scheduleId: string | null = null;

	@Property(nullableColumn(uuidColumn('queueGroup')))
	queueGroup: string | null = null;

	@Property(nullableColumn(varcharColumn('trigger')))
	trigger: DeploymentTrigger | null = null;

	@Property(nullableColumn(textColumn('triggeredBy')))
	triggeredBy: string | null = null;

	@ManyToOne({
		entity: () => ApiKey,
		mapToPk: true,
		joinColumn: 'apiKeyId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_deployment_api_key',
	})
	apiKeyId: string | null = null;

	@Property(nullableColumn(varcharColumn('sourceCommit')))
	sourceCommit: string | null = null;

	@Property(textColumn('title'))
	title: string;

	@Property({
		...textColumn('description'),
		default: DEFAULT_DEPLOYMENT_DESCRIPTION,
	})
	description: string = DEFAULT_DEPLOYMENT_DESCRIPTION;

	@Property({ ...booleanColumn('freshVolumes'), default: false })
	freshVolumes = false;

	@Property(varcharColumn('status'))
	status: DeploymentStatus;

	@Property(nullableColumn(varcharColumn('leaseOwner')))
	leaseOwner: string | null = null;

	@Property(nullableColumn(timestampColumn('leaseExpiresAt')))
	leaseExpiresAt: Date | null = null;

	@Property({ ...integerColumn('attempts'), default: 0 })
	attempts = 0;

	@Property(nullableColumn(uuidColumn('machineJobId')))
	machineJobId: string | null = null;

	@Property(nullableColumn(uuidColumn('buildId')))
	buildId: string | null = null;

	@ManyToOne({
		entity: () => Rollback,
		mapToPk: true,
		joinColumn: 'rollbackId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_deployment_rollback',
	})
	rollbackId: string | null = null;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_deployment_machine',
	})
	machineId: string | null = null;

	@Property(nullableColumn(timestampColumn('startedAt')))
	startedAt: Date | null = null;

	@Property(nullableColumn(timestampColumn('rolloutStartedAt')))
	rolloutStartedAt: Date | null = null;

	@Property(nullableColumn(timestampColumn('finishedAt')))
	finishedAt: Date | null = null;

	@Property(nullableColumn(textColumn('errorMessage')))
	errorMessage: string | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
