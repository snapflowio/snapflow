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
import { ServiceStatus } from '@snapflow/schemas/service/enums/service-status.enum';
import { GitProvider } from '../../git-provider/entities/git-provider.entity';
import {
	createdAtColumn,
	integerColumn,
	nullableColumn,
	textColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import { Service } from '../../service/entities/service.entity';

@Entity({ tableName: 'preview_deployment' })
@Unique({
	name: 'UQ_preview_deployment_pull_request',
	properties: ['serviceId', 'pullRequestId'],
})
@Unique({ name: 'UQ_preview_deployment_app_name', properties: ['appName'] })
@Index({
	name: 'IDX_preview_deployment_git_provider_pull_request',
	properties: ['gitProviderId', 'pullRequestId'],
})
@Index({
	name: 'IDX_preview_deployment_checked',
	properties: ['checkedAt', 'id'],
})
@Check({
	name: 'CHK_preview_deployment_status',
	expression: `"status" in (${sqlValueList(ServiceStatus)})`,
})
export class PreviewDeployment {
	[OptionalProps]?:
		| 'status'
		| 'pullRequestCommentId'
		| 'checkedAt'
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
		foreignKeyName: 'FK_preview_deployment_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => Service,
		mapToPk: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_preview_deployment_service',
	})
	serviceId: string;

	@ManyToOne({
		entity: () => GitProvider,
		mapToPk: true,
		joinColumn: 'gitProviderId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: 'FK_preview_deployment_git_provider',
	})
	gitProviderId: string | null;

	@Property(varcharColumn('appName'))
	appName: string;

	@Property({ ...varcharColumn('status'), default: ServiceStatus.IDLE })
	status: ServiceStatus = ServiceStatus.IDLE;

	@Property(textColumn('repository'))
	repository: string;

	@Property(textColumn('branch'))
	branch: string;

	@Property(varcharColumn('commit'))
	commit: string;

	@Property(varcharColumn('pullRequestId'))
	pullRequestId: string;

	@Property(integerColumn('pullRequestNumber'))
	pullRequestNumber: number;

	@Property(textColumn('pullRequestTitle'))
	pullRequestTitle: string;

	@Property(textColumn('pullRequestUrl'))
	pullRequestUrl: string;

	@Property(textColumn('pullRequestAuthor'))
	pullRequestAuthor: string;

	@Property(nullableColumn(varcharColumn('pullRequestCommentId')))
	pullRequestCommentId: string | null = null;

	@Property({
		...createdAtColumn,
		fieldName: 'checkedAt',
	})
	checkedAt: Date;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
