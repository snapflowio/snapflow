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
	Trigger,
} from '@mikro-orm/decorators/legacy';
import { BILLING_LEDGER_RETENTION_SETTING } from '../../billing/entities/billing-ledger.triggers';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { MachineRevocationReason } from '../enums/machine-revocation-reason.enum';
import {
	EVACUATION_STATES,
	FINAL_REVOCATION_STATES,
	MachineRevocationState,
	OPEN_REVOCATION_STATES,
} from '../enums/machine-revocation-state.enum';
import {
	MACHINE_COUNTER_COLUMN,
	MACHINE_OPTIONAL_TIMESTAMP_COLUMN,
} from './machine.columns';
import { Machine } from './machine.entity';

const REQUIRED_TIMESTAMP_COLUMN = {
	type: 'datetime',
	columnType: 'timestamptz(3)',
} as const;

@Trigger({
	name: 'machine_revocation_record',
	timing: 'before',
	events: ['update', 'delete'],
	body: `
		if TG_OP = 'DELETE' then
			if OLD."state" = '${MachineRevocationState.CANCELLED}'
				or current_setting('${BILLING_LEDGER_RETENTION_SETTING.name}', true) = '${BILLING_LEDGER_RETENTION_SETTING.value}' then
				return OLD;
			end if;
			raise exception 'The revocation of machine % is a record and cannot be deleted.', OLD."machineId"
				using errcode = 'integrity_constraint_violation';
		end if;
		if OLD."state" = '${MachineRevocationState.ERASED}'
			or (OLD."state" = '${MachineRevocationState.CANCELLED}' and NEW."state" <> OLD."state")
			or (OLD."state" = '${MachineRevocationState.ERASE_ORDERED}' and NEW."state" in (${sqlValueList(EVACUATION_STATES)}))
			or NEW."machineId" <> OLD."machineId"
			or NEW."startedAt" <> OLD."startedAt"
			or (OLD."escalatedAt" is not null and NEW."escalatedAt" is distinct from OLD."escalatedAt")
			or (OLD."eraseOrderedAt" is not null and NEW."eraseOrderedAt" is distinct from OLD."eraseOrderedAt") then
			raise exception 'The revocation of machine % is a record and cannot go back from %.', OLD."machineId", OLD."state"
				using errcode = 'integrity_constraint_violation';
		end if;
		return NEW;
	`,
})
@Entity({ tableName: 'machine_revocation' })
@Index({
	name: 'UQ_machine_revocation_open',
	expression: `create unique index "UQ_machine_revocation_open" on "machine_revocation" ("machineId") where "state" in (${sqlValueList(OPEN_REVOCATION_STATES)})`,
})
@Index({
	name: 'IDX_machine_revocation_machine',
	properties: ['machineId', 'startedAt'],
})
@Index({
	name: 'IDX_machine_revocation_restore',
	expression: `create index "IDX_machine_revocation_restore" on "machine_revocation" ("id") where "state" = '${MachineRevocationState.CANCELLED}' and "restoredAt" is null`,
})
@Check({
	name: 'CHK_machine_revocation_state',
	expression: `"state" in (${sqlValueList(MachineRevocationState)})`,
})
@Check({
	name: 'CHK_machine_revocation_reason',
	expression: `"reason" in (${sqlValueList(MachineRevocationReason)})`,
})
@Check({
	name: 'CHK_machine_revocation_progress',
	expression:
		'"remainingWorkloads" >= 0 and "remainingVolumes" >= 0 and "remainingBytes" >= 0 and "restoreAttempts" >= 0',
})
@Check({
	name: 'CHK_machine_revocation_erase',
	expression: `("state" not in (${sqlValueList(FINAL_REVOCATION_STATES)}) or "eraseOrderedAt" is not null) and ("state" not in (${sqlValueList(EVACUATION_STATES)}) or "eraseOrderedAt" is null) and ("eraseOrderedAt" is not null) = ("eraseCaseId" is not null) and ("erasedAt" is not null) = ("state" = '${MachineRevocationState.ERASED}') and ("cancelledAt" is not null) = ("state" = '${MachineRevocationState.CANCELLED}')`,
})
export class MachineRevocation {
	[OptionalProps]?:
		| 'id'
		| 'reason'
		| 'state'
		| 'remainingWorkloads'
		| 'remainingVolumes'
		| 'remainingBytes'
		| 'restoreAttempts'
		| 'escalatedAt'
		| 'eraseOrderedAt'
		| 'eraseCaseId'
		| 'erasedAt'
		| 'cancelledAt'
		| 'restoredAt';

	@PrimaryKey({
		type: 'uuid',
		columnType: 'uuid',
		defaultRaw: 'gen_random_uuid()',
	})
	id: string;

	@ManyToOne({
		entity: () => Machine,
		mapToPk: true,
		joinColumn: 'machineId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_machine_revocation_machine',
	})
	machineId: string;

	@Property({ type: 'string', columnType: 'varchar' })
	reason: MachineRevocationReason = MachineRevocationReason.LEGAL;

	@Property({ type: 'string', columnType: 'varchar' })
	state: MachineRevocationState = MachineRevocationState.EVACUATING;

	@Property({ ...REQUIRED_TIMESTAMP_COLUMN, fieldName: 'startedAt' })
	startedAt: Date;

	@Property({ type: 'boolean', fieldName: 'priorDraining' })
	priorDraining: boolean;

	@Property({
		...MACHINE_OPTIONAL_TIMESTAMP_COLUMN,
		fieldName: 'priorWithdrawnAt',
	})
	priorWithdrawnAt: Date | null;

	@Property({ ...MACHINE_COUNTER_COLUMN, fieldName: 'remainingWorkloads' })
	remainingWorkloads: number = 0;

	@Property({ ...MACHINE_COUNTER_COLUMN, fieldName: 'remainingVolumes' })
	remainingVolumes: number = 0;

	@Property({
		type: 'string',
		columnType: 'bigint',
		fieldName: 'remainingBytes',
		default: '0',
	})
	remainingBytes: string = '0';

	@Property({ ...REQUIRED_TIMESTAMP_COLUMN, fieldName: 'progressAt' })
	progressAt: Date;

	@Property({ ...MACHINE_OPTIONAL_TIMESTAMP_COLUMN, fieldName: 'escalatedAt' })
	escalatedAt: Date | null = null;

	@Property({
		...MACHINE_OPTIONAL_TIMESTAMP_COLUMN,
		fieldName: 'eraseOrderedAt',
	})
	eraseOrderedAt: Date | null = null;

	@Property({
		type: 'uuid',
		columnType: 'uuid',
		fieldName: 'eraseCaseId',
		nullable: true,
	})
	eraseCaseId: string | null = null;

	@Property({ ...MACHINE_OPTIONAL_TIMESTAMP_COLUMN, fieldName: 'erasedAt' })
	erasedAt: Date | null = null;

	@Property({ ...MACHINE_OPTIONAL_TIMESTAMP_COLUMN, fieldName: 'cancelledAt' })
	cancelledAt: Date | null = null;

	@Property({ ...MACHINE_OPTIONAL_TIMESTAMP_COLUMN, fieldName: 'restoredAt' })
	restoredAt: Date | null = null;

	@Property({ ...MACHINE_COUNTER_COLUMN, fieldName: 'restoreAttempts' })
	restoreAttempts: number = 0;
}
