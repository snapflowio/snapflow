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
	Entity,
	ManyToOne,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import {
	createdAtColumn,
	integerColumn,
	textColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { Organization } from '../../organization/entities/organization.entity';

@Entity({ tableName: 'ssh_known_host' })
@Unique({
	name: 'UQ_ssh_known_host_organization_address',
	properties: ['organizationId', 'host', 'port'],
})
export class SshKnownHost {
	[OptionalProps]?: 'createdAt';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_ssh_known_host_organization',
	})
	organizationId: string;

	@Property(varcharColumn('host'))
	host: string;

	@Property(integerColumn('port'))
	port: number;

	@Property(textColumn('publicKey'))
	publicKey: string;

	@Property(createdAtColumn)
	createdAt: Date;
}
