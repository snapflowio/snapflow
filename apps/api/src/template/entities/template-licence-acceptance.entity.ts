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
} from '@mikro-orm/decorators/legacy';
import {
	PLATFORM_PRINCIPAL_TYPE,
	type PlatformPrincipalType,
} from '../../common/types/platform-principal.types';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import { TEMPLATE_COLUMN_LENGTHS } from '../constants/template.constants';
import { TemplateVersion } from './template-version.entity';

@Entity({ tableName: 'template_licence_acceptance' })
@Index({
	name: 'IDX_template_licence_acceptance_deployment',
	properties: ['deploymentId', 'licenceId', 'acceptedAt'],
})
@Index({
	name: 'IDX_template_licence_acceptance_organization',
	properties: ['organizationId', 'acceptedAt'],
})
@Index({
	name: 'IDX_template_licence_acceptance_version',
	properties: ['version'],
})
@Check({
	name: 'CHK_template_licence_acceptance_principal_type',
	expression: `"acceptedByPrincipalType" in (${sqlValueList(PLATFORM_PRINCIPAL_TYPE)})`,
})
export class TemplateLicenceAcceptance {
	[OptionalProps]?: 'acceptedAt' | 'requestIp';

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
		foreignKeyName: 'FK_template_licence_acceptance_organization',
	})
	organizationId: string;

	@Property({
		type: 'uuid',
		columnType: 'uuid',
		fieldName: 'deploymentId',
	})
	deploymentId: string;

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
		columnTypes: [
			`varchar(${TEMPLATE_COLUMN_LENGTHS.templateId})`,
			`varchar(${TEMPLATE_COLUMN_LENGTHS.versionKey})`,
		],
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_template_licence_acceptance_version',
	})
	version: Rel<TemplateVersion>;

	@Property({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.identifier})`,
		fieldName: 'licenceId',
	})
	licenceId: string;

	@Property({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.revision})`,
	})
	revision: string;

	@Property({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.licenceUrl})`,
	})
	url: string;

	@Property({
		type: 'string',
		columnType: 'varchar',
		fieldName: 'acceptedByPrincipalType',
	})
	acceptedByPrincipalType: PlatformPrincipalType;

	@Property({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.principalId})`,
		fieldName: 'acceptedByPrincipalId',
	})
	acceptedByPrincipalId: string;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'acceptedAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	acceptedAt: Date;

	@Property({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.requestIp})`,
		fieldName: 'requestIp',
		nullable: true,
	})
	requestIp: string | null = null;
}
