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
import { DEPLOYMENT_ADDRESS } from '../constants/public-port.constants';
import { Exposure } from './exposure.entity';

@Entity({ tableName: 'deployment_address' })
@Check({
	name: 'CHK_deployment_address_dns_attempt',
	expression: '"dnsAttempt" >= 0',
})
@Check({
	name: 'CHK_deployment_address_dns_activation',
	expression: '"dnsActivatedAt" is null or "dnsTargetHost" is not null',
})
@Unique({
	name: 'UQ_deployment_address_label',
	properties: ['label'],
})
@Index({
	name: 'IDX_deployment_address_exposure',
	properties: ['exposureId'],
})
@Index({
	name: 'IDX_deployment_address_organization',
	properties: ['organizationId'],
})
export class DeploymentAddress {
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
		foreignKeyName: 'FK_deployment_address_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => Exposure,
		mapToPk: true,
		joinColumn: 'exposureId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_deployment_address_exposure',
	})
	exposureId: string;

	@Property({
		type: 'string',
		columnType: `varchar(${DEPLOYMENT_ADDRESS.maximumLabelLength})`,
	})
	label: string;

	@Property({
		type: 'string',
		columnType: `varchar(${NETWORKING_LIMITS.maximumHostnameLength})`,
		fieldName: 'dnsTargetHost',
		nullable: true,
	})
	dnsTargetHost: string | null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'dnsActivatedAt',
		nullable: true,
	})
	dnsActivatedAt: Date | null;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'dnsAttempt',
		default: 0,
	})
	dnsAttempt: number = 0;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'dnsRetryAt',
		nullable: true,
	})
	dnsRetryAt: Date | null;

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
