/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OptionalProps } from '@mikro-orm/core';
import { Entity, ManyToOne, Property } from '@mikro-orm/decorators/legacy';
import {
	booleanColumn,
	createdAtColumn,
	textColumn,
	updatedAtColumn,
} from '../../infra/database/utils/entity-columns.util';
import { Organization } from '../../organization/entities/organization.entity';
import { Service } from './service.entity';

@Entity({ tableName: 'service_maintenance' })
export class ServiceMaintenance {
	[OptionalProps]?: 'createdAt' | 'updatedAt';

	@ManyToOne({
		entity: () => Service,
		primary: true,
		mapToPk: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_maintenance_service',
	})
	serviceId: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_maintenance_organization',
	})
	organizationId: string;

	@Property(booleanColumn('enabled'))
	enabled: boolean;

	@Property({ ...textColumn('html'), nullable: true })
	html: string | null;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
