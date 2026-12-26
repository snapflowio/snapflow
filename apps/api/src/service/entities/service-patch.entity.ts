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
	ManyToOne,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import { ServicePatchType } from '@snapflow/schemas/service/enums/service-patch-type.enum';
import {
	booleanColumn,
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

@Entity({ tableName: 'service_patch' })
@Unique({
	name: 'UQ_service_patch_file_path',
	properties: ['serviceId', 'filePath'],
})
@Check({
	name: 'CHK_service_patch_type',
	expression: `"type" in (${sqlValueList(ServicePatchType)})`,
})
export class ServicePatch {
	[OptionalProps]?: 'createdAt' | 'updatedAt' | 'encryptedContent' | 'enabled';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_patch_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => Service,
		mapToPk: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_patch_service',
	})
	serviceId: string;

	@Property(varcharColumn('type'))
	type: ServicePatchType;

	@Property(textColumn('filePath'))
	filePath: string;

	@Property(nullableColumn(textColumn('encryptedContent')))
	encryptedContent: string | null = null;

	@Property({ ...booleanColumn('enabled'), default: true })
	enabled = true;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
