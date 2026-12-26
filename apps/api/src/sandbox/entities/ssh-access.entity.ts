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
	ManyToOne,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import { AUTH_CREDENTIAL_TYPES } from '../../common/types/organization-auth-context.types';
import {
	uuidColumn,
	varcharColumn,
} from '../../infra/database/utils/entity-columns.util';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import type { AccessCredential } from '../../networking/utils/protected-access-session.util';
import { User } from '../../user/entities/user.entity';
import { WorkloadPlacement } from '../../workload/entities/workload-placement.entity';
import { Sandbox } from './sandbox.entity';

@Entity({ tableName: 'ssh_access' })
@Unique({
	name: 'UQ_ssh_access_sandbox_user',
	properties: ['sandboxId', 'userId'],
})
@Unique({ name: 'UQ_ssh_access_token_hash', properties: ['tokenHash'] })
@Check({
	name: 'CHK_ssh_access_credential_type',
	expression: `"credentialType" in (${sqlValueList(AUTH_CREDENTIAL_TYPES)})`,
})
export class SshAccess {
	@PrimaryKey({
		type: 'uuid',
		columnType: 'uuid',
		defaultRaw: 'gen_random_uuid()',
	})
	id: string;

	@ManyToOne({
		entity: () => Sandbox,
		mapToPk: true,
		joinColumn: 'sandboxId',
		columnType: 'varchar',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'ssh_access_sandboxId_fk',
	})
	sandboxId: string;

	@ManyToOne({
		entity: () => WorkloadPlacement,
		mapToPk: true,
		joinColumn: 'placementId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_ssh_access_placement',
	})
	placementId: string;

	@ManyToOne({
		entity: () => User,
		mapToPk: true,
		joinColumn: 'userId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_ssh_access_user',
	})
	userId: string;

	@Property(varcharColumn('credentialType'))
	credentialType: AccessCredential['type'];

	@Property(uuidColumn('credentialId'))
	credentialId: string;

	@Property({
		type: 'string',
		columnType: 'text',
		fieldName: 'tokenHash',
	})
	tokenHash: string;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'expiresAt',
	})
	expiresAt: Date;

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
