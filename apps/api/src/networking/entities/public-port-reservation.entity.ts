/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Check,
	Entity,
	Index,
	ManyToOne,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import { Organization } from '../../organization/entities/organization.entity';
import { NETWORKING_LIMITS } from '../constants/networking.constants';
import { NETWORKING_DATABASE_CHECK } from '../constants/networking-database-check.constants';
import type { PublicPortProtocol } from '../types/networking.types';
import { Exposure } from './exposure.entity';

@Entity({ tableName: 'public_port_reservation' })
@Check({
	name: 'CHK_public_port_reservation_protocol',
	expression: NETWORKING_DATABASE_CHECK.publicPortProtocol,
})
@Check({
	name: 'CHK_public_port_reservation_port',
	expression: `"port" >= ${NETWORKING_LIMITS.minimumPort} and "port" <= ${NETWORKING_LIMITS.maximumPort}`,
})
@Unique({
	name: 'UQ_public_port_reservation_port',
	properties: ['protocol', 'port'],
})
@Unique({
	name: 'UQ_public_port_reservation_exposure',
	properties: ['exposureId'],
})
@Index({
	name: 'IDX_public_port_reservation_organization',
	properties: ['organizationId'],
})
@Index({
	name: 'IDX_public_port_reservation_block',
	properties: ['blockId'],
})
export class PublicPortReservation {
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
		foreignKeyName: 'FK_public_port_reservation_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => Exposure,
		mapToPk: true,
		joinColumn: 'exposureId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_public_port_reservation_exposure',
	})
	exposureId: string;

	@Property({
		type: 'string',
		columnType: 'varchar',
	})
	protocol: PublicPortProtocol;

	@Property({
		type: 'integer',
		columnType: 'integer',
	})
	port: number;

	@Property({
		type: 'uuid',
		columnType: 'uuid',
		fieldName: 'blockId',
	})
	blockId: string;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'createdAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	createdAt: Date;
}
