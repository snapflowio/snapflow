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
import { ServiceMountType } from '@snapflow/schemas/service/enums/service-mount-type.enum';
import {
	createdAtColumn,
	nullableColumn,
	textColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { Organization } from '../../organization/entities/organization.entity';
import { Service } from './service.entity';

@Entity({ tableName: 'service_mount' })
@Index({
	name: 'IDX_service_mount_service_created',
	properties: ['serviceId', 'createdAt'],
})
@Unique({
	name: 'UQ_service_mount_path',
	properties: ['serviceId', 'mountPath'],
	where: '"serviceName" is null',
})
@Unique({
	name: 'UQ_service_mount_service_name_path',
	properties: ['serviceId', 'serviceName', 'mountPath'],
	where: '"serviceName" is not null',
})
@Check({
	name: 'CHK_service_mount_type',
	expression: `"type" in (${sqlValueList(ServiceMountType)})`,
})
@Check({
	name: 'CHK_service_mount_source',
	expression: `("type" = '${ServiceMountType.VOLUME}' and "volumeName" is not null) or ("type" = '${ServiceMountType.FILE}' and "filePath" is not null)`,
})
export class ServiceMount {
	[OptionalProps]?:
		| 'createdAt'
		| 'updatedAt'
		| 'volumeName'
		| 'filePath'
		| 'encryptedContent'
		| 'serviceName';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_mount_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => Service,
		mapToPk: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_mount_service',
	})
	serviceId: string;

	@Property(varcharColumn('type'))
	type: ServiceMountType;

	@Property(nullableColumn(textColumn('volumeName')))
	volumeName: string | null = null;

	@Property(nullableColumn(textColumn('filePath')))
	filePath: string | null = null;

	@Property(nullableColumn(textColumn('encryptedContent')))
	encryptedContent: string | null = null;

	@Property(textColumn('mountPath'))
	mountPath: string;

	@Property(nullableColumn(textColumn('serviceName')))
	serviceName: string | null = null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
