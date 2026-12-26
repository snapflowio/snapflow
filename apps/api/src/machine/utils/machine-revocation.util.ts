/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { syncListedSince } from '../../marketplace/utils/listings/listing-offer.util';
import {
	type ConfirmedCase,
	hasServiceStopped,
	lockedConfirmedCase,
} from '../../settlement/queries/sanctions/service-stopping-cases.query';
import {
	MACHINE_IDENTITY_REVOKED_REASON,
	MACHINE_REVOCATION_WITHDRAWN_REASON,
	MACHINE_REVOKED_REASON,
} from '../constants/machine.constants';
import type { MachineRevocationDto } from '../dto/machine-revocation.dto';
import { Machine } from '../entities/machine.entity';
import { MachineRevocation } from '../entities/machine-revocation.entity';
import {
	EVACUATION_STATES,
	FINAL_REVOCATION_STATES,
	MachineRevocationState,
	OPEN_REVOCATION_STATES,
} from '../enums/machine-revocation-state.enum';
import { MachineState } from '../enums/machine-state.enum';
import { evacuationRemaining } from '../queries/machine-evacuation.query';
import {
	lockMachinesForUpdate,
	RETIRED_MACHINE_STATES,
} from './machine-lock.util';

const EVACUATING: ReadonlySet<MachineRevocationState> = new Set(
	EVACUATION_STATES
);

export function isEvacuating({
	state,
}: Pick<MachineRevocation, 'state'>): boolean {
	return EVACUATING.has(state);
}

export function retiredByRevocation({
	state,
	readinessReason,
}: Pick<Machine, 'state' | 'readinessReason'>): boolean {
	return (
		RETIRED_MACHINE_STATES.includes(state) &&
		readinessReason === MACHINE_REVOKED_REASON
	);
}

export function openRevocation(
	manager: EntityManager,
	machineId: string,
	{ lock = false } = {}
): Promise<MachineRevocation | null> {
	return manager.findOne(
		MachineRevocation,
		{ machineId, state: { $in: [...OPEN_REVOCATION_STATES] } },
		lock ? { lockMode: LockMode.PESSIMISTIC_WRITE } : {}
	);
}

export async function openRevocations(
	manager: EntityManager,
	machineIds: readonly string[]
): Promise<Map<string, MachineRevocation>> {
	if (machineIds.length === 0) return new Map();
	const found = await manager.find(MachineRevocation, {
		machineId: { $in: [...machineIds] },
		state: { $in: [...OPEN_REVOCATION_STATES] },
	});
	return new Map(found.map((revocation) => [revocation.machineId, revocation]));
}

export function eraseOrder(
	manager: EntityManager,
	machineId: string
): Promise<MachineRevocation | null> {
	return manager.findOne(MachineRevocation, {
		machineId,
		state: MachineRevocationState.ERASE_ORDERED,
	});
}

export async function erasedByRevocation(
	manager: EntityManager,
	machineId: string
): Promise<boolean> {
	const final = await manager.find(
		MachineRevocation,
		{ machineId, state: { $in: [...FINAL_REVOCATION_STATES] } },
		{ fields: ['state'], disableIdentityMap: true }
	);
	return (
		final.length > 0 &&
		final.every(({ state }) => state === MachineRevocationState.ERASED)
	);
}

export async function hasFinalRevocation(
	manager: EntityManager,
	machineId: string
): Promise<boolean> {
	const final = await manager.count(MachineRevocation, {
		machineId,
		state: { $in: [...FINAL_REVOCATION_STATES] },
	});
	return final > 0;
}

export async function revocationStanding(
	manager: EntityManager,
	machineId: string
): Promise<MachineRevocationDto | null> {
	const revocation = await openRevocation(manager, machineId);
	return revocation
		? {
				reason: revocation.reason,
				final: revocation.state === MachineRevocationState.ERASE_ORDERED,
			}
		: null;
}

export function orderErase(
	revocation: MachineRevocation,
	now: Date,
	confirmed: ConfirmedCase
): void {
	revocation.state = MachineRevocationState.ERASE_ORDERED;
	revocation.eraseOrderedAt = now;
	revocation.eraseCaseId = confirmed.id;
}

export interface ReportedErase {
	record: MachineRevocation;
	orderWithdrawn: boolean;
}

export async function recordErase(
	manager: EntityManager,
	machine: Machine,
	now: Date
): Promise<ReportedErase | null> {
	const open = await openRevocation(manager, machine.id, { lock: true });
	if (open?.state === MachineRevocationState.ERASE_ORDERED) {
		open.state = MachineRevocationState.ERASED;
		open.erasedAt = now;
		return { record: open, orderWithdrawn: false };
	}
	const [ordered] = await manager.find(
		MachineRevocation,
		{ machineId: machine.id, eraseOrderedAt: { $ne: null } },
		{
			orderBy: { startedAt: 'desc' },
			limit: 1,
			lockMode: LockMode.PESSIMISTIC_WRITE,
		}
	);
	if (ordered?.state !== MachineRevocationState.CANCELLED) return null;
	const record =
		open ??
		manager.create(MachineRevocation, {
			machineId: machine.id,
			startedAt: now,
			progressAt: now,
			priorDraining: machine.draining,
			priorWithdrawnAt: machine.withdrawnAt,
		});
	record.state = MachineRevocationState.ERASED;
	record.eraseOrderedAt = ordered.eraseOrderedAt;
	record.eraseCaseId = ordered.eraseCaseId;
	record.erasedAt = now;
	machine.withdrawnAt ??= now;
	return { record, orderWithdrawn: true };
}

async function release(
	manager: EntityManager,
	machine: Machine,
	revocation: MachineRevocation,
	now: Date
): Promise<void> {
	const retired = RETIRED_MACHINE_STATES.includes(machine.state);
	const identityKept = machine.identityKeyId !== null;
	if (machine.state === MachineState.DECOMMISSIONED && !identityKept) {
		machine.readinessReason = MACHINE_IDENTITY_REVOKED_REASON;
	} else {
		machine.draining = revocation.priorDraining;
		machine.withdrawnAt = revocation.priorWithdrawnAt;
		if (retired) {
			machine.state = MachineState.DISABLED;
			machine.readinessReason = identityKept
				? MACHINE_REVOCATION_WITHDRAWN_REASON
				: MACHINE_IDENTITY_REVOKED_REASON;
		}
		await syncListedSince(manager, machine);
	}
	revocation.state = MachineRevocationState.CANCELLED;
	revocation.cancelledAt = now;
}

async function supersedeUnrestored(
	manager: EntityManager,
	machineIds: readonly string[],
	now: Date
): Promise<void> {
	await manager.nativeUpdate(
		MachineRevocation,
		{
			machineId: { $in: [...machineIds] },
			state: MachineRevocationState.CANCELLED,
			restoredAt: null,
		},
		{ restoredAt: now }
	);
}

async function lockedOrganizationMachines(
	manager: EntityManager,
	organizationId: string
): Promise<Machine[]> {
	const found = await manager.find(
		Machine,
		{ organizationId },
		{ fields: ['id'], orderBy: { id: 'asc' } }
	);
	return lockMachinesForUpdate(
		manager,
		found.map(({ id }) => id)
	);
}

async function startEvacuations(
	manager: EntityManager,
	machines: readonly Machine[],
	now: Date
): Promise<void> {
	const prior = new Map(
		machines.map(({ id, draining, withdrawnAt }) => [
			id,
			{ draining, withdrawnAt },
		])
	);
	for (const machine of machines) {
		machine.draining = true;
		machine.withdrawnAt ??= now;
		await syncListedSince(manager, machine);
	}
	await manager.flush();
	await supersedeUnrestored(
		manager,
		machines.map(({ id }) => id),
		now
	);
	for (const machine of machines) {
		const remaining = await evacuationRemaining(manager, machine.id);
		manager.create(MachineRevocation, {
			machineId: machine.id,
			startedAt: now,
			progressAt: now,
			priorDraining: prior.get(machine.id)?.draining ?? false,
			priorWithdrawnAt: prior.get(machine.id)?.withdrawnAt ?? null,
			remainingWorkloads: remaining.workloads,
			remainingVolumes: remaining.volumes,
			remainingBytes: remaining.bytes.toString(),
		});
	}
	await manager.flush();
}

export async function withdrawEraseOrder(
	manager: EntityManager,
	machine: Machine,
	revocation: MachineRevocation,
	now: Date
): Promise<boolean> {
	await release(manager, machine, revocation, now);
	await manager.flush();
	if (
		RETIRED_MACHINE_STATES.includes(machine.state) ||
		!(await hasServiceStopped(manager, machine.organizationId))
	) {
		return false;
	}
	await startEvacuations(manager, [machine], now);
	return true;
}

export async function startOrganizationEvacuation(
	manager: EntityManager,
	organizationId: string
): Promise<string[]> {
	const confirmed = await lockedConfirmedCase(manager, organizationId);
	const machines = await lockedOrganizationMachines(manager, organizationId);
	const open = await openRevocations(
		manager,
		machines.map(({ id }) => id)
	);
	const now = await databaseNow(manager);
	for (const machine of machines) {
		const revocation = open.get(machine.id);
		if (
			confirmed !== null ||
			revocation?.state !== MachineRevocationState.ERASE_ORDERED
		) {
			continue;
		}
		await release(manager, machine, revocation, now);
		open.delete(machine.id);
	}
	await manager.flush();
	const startable = machines.filter(
		({ id, state }) => !RETIRED_MACHINE_STATES.includes(state) && !open.has(id)
	);
	if (startable.length === 0) return [];
	await startEvacuations(manager, startable, now);
	return startable.map(({ id }) => id);
}

export async function cancelOrganizationEvacuation(
	manager: EntityManager,
	organizationId: string
): Promise<string[]> {
	const machines = await lockedOrganizationMachines(manager, organizationId);
	const open = await openRevocations(
		manager,
		machines.map(({ id }) => id)
	);
	const cancelled: string[] = [];
	const now = await databaseNow(manager);
	for (const machine of machines) {
		const revocation = open.get(machine.id);
		if (!revocation) continue;
		await release(manager, machine, revocation, now);
		cancelled.push(machine.id);
	}
	await manager.flush();
	return cancelled;
}

export async function recordHostLeaving(
	manager: EntityManager,
	machine: Pick<Machine, 'id' | 'withdrawnAt'>,
	{ withdrawn }: { withdrawn: boolean }
): Promise<void> {
	const revocation = await openRevocation(manager, machine.id, { lock: true });
	if (!revocation) return;
	revocation.priorDraining = true;
	if (withdrawn) revocation.priorWithdrawnAt ??= machine.withdrawnAt;
}
