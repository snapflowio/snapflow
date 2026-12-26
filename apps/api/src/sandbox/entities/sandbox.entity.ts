/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Rel } from '@mikro-orm/core';
import {
	Check,
	Entity,
	Formula,
	Index,
	ManyToOne,
	OneToOne,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import {
	DEFAULT_SANDBOX_STOP_INTERVAL_MINUTES,
	ORGANIZATION_ARCHIVE_INTERVAL_MINUTES,
} from '@snapflow/schemas/sandbox/constants/sandbox.constants';
import { Environment } from '../../environment/entities/environment.entity';
import { Organization } from '../../organization/entities/organization.entity';
import type { EnvironmentTarget } from '../../organization/queries/environment-target.query';
import { Workload } from '../../workload/entities/workload.entity';
import {
	DEFAULT_SANDBOX_DELETE_INTERVAL_MINUTES,
	SANDBOX_ENVIRONMENT_FOREIGN_KEY,
	SOFT_DELETED_SANDBOX_NAME_PREFIX,
} from '../constants/sandbox.constants';
import { sandboxEnvironmentSql } from '../queries/sandbox-environment.query';
import { sandboxRecoveringSql } from '../queries/sandbox-recovering.query';

@Entity({ tableName: 'sandbox' })
@Unique({
	name: 'UQ_sandbox_organization_name',
	properties: ['organizationId', 'name'],
})
@Index({
	name: 'IDX_sandbox_labels',
	expression:
		'create index "IDX_sandbox_labels" on "sandbox" using gin ("labels" jsonb_path_ops)',
})
@Index({
	name: 'IDX_sandbox_environment_created',
	properties: ['environmentId', 'createdAt'],
})
@Check({
	name: 'CHK_sandbox_environment_network',
	expression: 'not "joinEnvironmentNetwork" or "environmentId" is not null',
})
export class Sandbox {
	@PrimaryKey({ type: 'string', columnType: 'varchar' })
	id: string;

	@OneToOne({
		entity: () => Workload,
		owner: true,
		joinColumn: 'workloadId',
		columnType: 'varchar',
		unique: 'UQ_sandbox_workload',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_sandbox_workload',
	})
	workload: Rel<Workload>;

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'restrict',
		updateRule: 'no action',
		foreignKeyName: 'FK_sandbox_organization',
	})
	organizationId: string;

	@ManyToOne({
		entity: () => Environment,
		mapToPk: true,
		joinColumn: 'environmentId',
		columnType: 'uuid',
		nullable: true,
		deleteRule: 'set null',
		updateRule: 'no action',
		foreignKeyName: SANDBOX_ENVIRONMENT_FOREIGN_KEY,
	})
	environmentId: string | null = null;

	@Property({
		type: 'boolean',
		columnType: 'boolean',
		fieldName: 'joinEnvironmentNetwork',
		default: false,
	})
	joinEnvironmentNetwork = false;

	@Formula<Sandbox>(sandboxEnvironmentSql, { type: 'json', nullable: true })
	environment: EnvironmentTarget | null = null;

	@Formula<Sandbox>(sandboxRecoveringSql, { type: 'boolean' })
	recovering = false;

	@Property({ type: 'string', columnType: 'varchar' })
	name: string;

	@Property({ type: 'json', columnType: 'jsonb', defaultRaw: "'{}'::jsonb" })
	labels: Record<string, string> = {};

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'autoStopInterval',
		default: DEFAULT_SANDBOX_STOP_INTERVAL_MINUTES,
	})
	autoStopInterval = DEFAULT_SANDBOX_STOP_INTERVAL_MINUTES;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'autoArchiveInterval',
		default: ORGANIZATION_ARCHIVE_INTERVAL_MINUTES,
	})
	autoArchiveInterval = ORGANIZATION_ARCHIVE_INTERVAL_MINUTES;

	@Property({
		type: 'integer',
		columnType: 'integer',
		fieldName: 'autoDeleteInterval',
		default: DEFAULT_SANDBOX_DELETE_INTERVAL_MINUTES,
	})
	autoDeleteInterval = DEFAULT_SANDBOX_DELETE_INTERVAL_MINUTES;

	@Property({
		type: 'boolean',
		columnType: 'boolean',
		fieldName: 'usesSecrets',
		default: false,
	})
	usesSecrets = false;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'stoppedAt',
		nullable: true,
	})
	stoppedAt: Date | null = null;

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

	constructor(workload?: Workload) {
		if (!workload) return;
		this.id = workload.id;
		this.workload = workload;
		this.organizationId = workload.organizationId;
		this.name = workload.name;
	}

	static softDeletedName(name: string): string {
		return `${SOFT_DELETED_SANDBOX_NAME_PREFIX}${name}_${Date.now()}`;
	}
}
