/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OptionalProps, type Rel } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import type {
	TemplateInputValues,
	TemplatePublicPorts,
} from '@snapflow/schemas/template/schemas/template-requests.schema';
import { Organization } from '../../organization/entities/organization.entity';
import { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { TEMPLATE_COLUMN_LENGTHS } from '../constants/template.constants';
import { TEMPLATE_DATABASE_CHECK } from '../constants/template-database-check.constants';
import type { TemplateDeploymentFailure } from '../enums/template-deployment-failure.enum';
import {
	TEMPLATE_DEPLOYMENT_PHASE,
	type TemplateDeploymentPhase,
} from '../enums/template-deployment-phase.enum';
import type { TemplateDeploymentOperation } from '../types/template-deployment-operation.types';
import { TemplateVersion } from './template-version.entity';

const VERSION_COLUMN_TYPES = [
	`varchar(${TEMPLATE_COLUMN_LENGTHS.templateId})`,
	`varchar(${TEMPLATE_COLUMN_LENGTHS.versionKey})`,
];

@Entity({ tableName: 'template_deployment' })
@Unique({
	name: 'UQ_template_deployment_slug',
	properties: ['slug'],
})
@Unique({
	name: 'UQ_template_deployment_sandbox',
	properties: ['sandboxId'],
})
@Index({
	name: 'IDX_template_deployment_organization_created',
	properties: ['organizationId', 'createdAt', 'id'],
})
@Index({
	name: 'IDX_template_deployment_template_created',
	properties: ['templateId', 'createdAt'],
})
@Index({
	name: 'IDX_template_deployment_version',
	properties: ['version'],
})
@Index({
	name: 'IDX_template_deployment_previous_version',
	expression:
		'create index "IDX_template_deployment_previous_version" on "template_deployment" ("templateId", "previousVersionKey") where "previousVersionKey" is not null',
})
@Check({
	name: 'CHK_template_deployment_phase',
	expression: TEMPLATE_DATABASE_CHECK.deploymentPhase,
})
@Check({
	name: 'CHK_template_deployment_slug',
	expression: TEMPLATE_DATABASE_CHECK.deploymentSlug,
})
@Check({
	name: 'CHK_template_deployment_error',
	expression: TEMPLATE_DATABASE_CHECK.deploymentError,
})
@Check({
	name: 'CHK_template_deployment_previous_version',
	expression: TEMPLATE_DATABASE_CHECK.deploymentPreviousVersion,
})
@Check({
	name: 'CHK_template_deployment_external_probe',
	expression: TEMPLATE_DATABASE_CHECK.deploymentExternalProbe,
})
export class TemplateDeployment {
	[OptionalProps]?:
		| 'phase'
		| 'phaseChangedAt'
		| 'previousVersion'
		| 'publicPorts'
		| 'operation'
		| 'externalProbeAt'
		| 'externalProbeOk'
		| 'errorCode'
		| 'errorReason'
		| 'createdAt'
		| 'updatedAt';

	@PrimaryKey({
		type: 'uuid',
		columnType: 'uuid',
		defaultRaw: 'gen_random_uuid()',
	})
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_template_deployment_organization',
	})
	organizationId: string;

	@Property({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.templateId})`,
		fieldName: 'templateId',
	})
	templateId: string;

	@ManyToOne({
		entity: () => TemplateVersion,
		joinColumns: ['templateId', 'versionKey'],
		referencedColumnNames: ['templateId', 'versionKey'],
		ownColumns: ['versionKey'],
		columnTypes: VERSION_COLUMN_TYPES,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_template_deployment_version',
	})
	version: Rel<TemplateVersion>;

	@ManyToOne({
		entity: () => TemplateVersion,
		joinColumns: ['templateId', 'previousVersionKey'],
		referencedColumnNames: ['templateId', 'versionKey'],
		ownColumns: ['previousVersionKey'],
		columnTypes: VERSION_COLUMN_TYPES,
		nullable: true,
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_template_deployment_previous_version',
	})
	previousVersion: Rel<TemplateVersion> | null = null;

	@Property({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.deploymentName})`,
	})
	name: string;

	@Property({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.slug})`,
	})
	slug: string;

	@ManyToOne({
		entity: () => Sandbox,
		mapToPk: true,
		joinColumn: 'sandboxId',
		columnType: 'varchar',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_template_deployment_sandbox',
	})
	sandboxId: string;

	@Property({
		type: 'string',
		columnType: 'varchar',
		default: TEMPLATE_DEPLOYMENT_PHASE.PROVISIONING,
	})
	phase: TemplateDeploymentPhase = TEMPLATE_DEPLOYMENT_PHASE.PROVISIONING;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'phaseChangedAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	phaseChangedAt: Date;

	@Property({
		type: 'json',
		columnType: 'jsonb',
	})
	inputs: TemplateInputValues;

	@Property({
		type: 'json',
		columnType: 'jsonb',
		fieldName: 'publicPorts',
		defaultRaw: "'{}'",
	})
	publicPorts: TemplatePublicPorts = {};

	@Property({
		type: 'json',
		columnType: 'jsonb',
		nullable: true,
	})
	operation: TemplateDeploymentOperation | null = null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'externalProbeAt',
		nullable: true,
	})
	externalProbeAt: Date | null = null;

	@Property({
		type: 'boolean',
		fieldName: 'externalProbeOk',
		nullable: true,
	})
	externalProbeOk: boolean | null = null;

	@Property({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.errorCode})`,
		fieldName: 'errorCode',
		nullable: true,
	})
	errorCode: TemplateDeploymentFailure | null = null;

	@Property({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.errorReason})`,
		fieldName: 'errorReason',
		nullable: true,
	})
	errorReason: string | null = null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'createdAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	createdAt: Date;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'updatedAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
		onUpdate: () => new Date(),
	})
	updatedAt: Date;
}
