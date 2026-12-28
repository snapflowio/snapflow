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
import { SERVICE_PORT_LIMITS } from '@snapflow/schemas/service/constants/service-port.constants';
import { ServicePortProtocol } from '@snapflow/schemas/service/enums/service-port-protocol.enum';
import {
	booleanColumn,
	createdAtColumn,
	integerColumn,
	nullableColumn,
	textColumn,
	updatedAtColumn,
	uuidPrimaryKey,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { PublicPortReservation } from '../../networking/entities/public-port-reservation.entity';
import { Organization } from '../../organization/entities/organization.entity';
import { Service } from './service.entity';

@Entity({ tableName: 'service_port' })
@Index({
	name: 'IDX_service_port_service_created',
	properties: ['serviceId', 'createdAt'],
})
@Index({
	name: 'IDX_service_port_reservation',
	properties: ['reservationId'],
})
@Check({
	name: 'CHK_service_port_protocol',
	expression: `"protocol" in (${sqlValueList(ServicePortProtocol)})`,
})
@Check({
	name: 'CHK_service_port_target_port',
	expression: `"targetPort" >= ${SERVICE_PORT_LIMITS.MINIMUM_PORT} and "targetPort" <= ${SERVICE_PORT_LIMITS.MAXIMUM_PORT}`,
})
export class ServicePort {
	[OptionalProps]?:
		| 'createdAt'
		| 'updatedAt'
		| 'requestedPort'
		| 'serviceName'
		| 'declared';

	@PrimaryKey(uuidPrimaryKey)
	id: string;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_port_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => Service,
		mapToPk: true,
		joinColumn: 'serviceId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_port_service',
	})
	serviceId: string;

	@ManyToOne({
		entity: () => PublicPortReservation,
		mapToPk: true,
		joinColumn: 'reservationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_service_port_reservation',
	})
	reservationId: string;

	@Property(integerColumn('publishedPort'))
	publishedPort: number;

	@Property(nullableColumn(integerColumn('requestedPort')))
	requestedPort: number | null = null;

	@Property(integerColumn('targetPort'))
	targetPort: number;

	@Property(varcharColumn('protocol'))
	protocol: ServicePortProtocol;

	@Property(nullableColumn(textColumn('serviceName')))
	serviceName: string | null = null;

	@Property({ ...booleanColumn('declared'), default: false })
	declared = false;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
