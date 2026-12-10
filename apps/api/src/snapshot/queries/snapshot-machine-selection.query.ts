/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MachineSnapshotTargetReason } from '../../machine/enums/machine-snapshot-target-reason.enum';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { RENTER_LISTING_SQL } from '../../marketplace/utils/listings/listing-offer.util';
import type { Snapshot } from '../entities/snapshot.entity';
import { SnapshotState } from '../enums/snapshot-state.enum';

export enum MachinePool {
	OWNER = 'owner',
	MARKETPLACE = 'marketplace',
}

export type SelectableSnapshot = Pick<
	Snapshot,
	'gpu' | 'gpuType' | 'organizationId'
>;

type MachinePredicate = Readonly<{ sql: string; bindings: unknown[] }>;

function machinePredicate(
	snapshot: SelectableSnapshot,
	pool: MachinePool
): MachinePredicate {
	const gpuSql =
		snapshot.gpu > 0 ? 'machine."gpuCount" >= ?' : 'machine."gpuCount" = 0';
	const poolSql =
		pool === MachinePool.OWNER
			? 'machine."organizationId" IS NOT DISTINCT FROM ?'
			: `machine."organizationId" IS DISTINCT FROM ?
			AND EXISTS (
			  SELECT 1 FROM machine_listing listing
			  WHERE listing."machineId" = machine.id AND ${RENTER_LISTING_SQL.sql}
			)`;
	return {
		sql: `machine.state = ?
		  AND machine.unschedulable = false AND machine.draining = false
		  AND ${gpuSql}
		  AND machine."gpuType" IS NOT DISTINCT FROM ?
		  AND ${poolSql}`,
		bindings: [
			MachineState.READY,
			...(snapshot.gpu > 0 ? [snapshot.gpu] : []),
			snapshot.gpuType,
			snapshot.organizationId ?? null,
			...(pool === MachinePool.MARKETPLACE ? RENTER_LISTING_SQL.bindings : []),
		],
	};
}

export async function scaleDownTargetIds(
	manager: EntityManager,
	snapshot: SelectableSnapshot,
	ref: string,
	params: Readonly<{ protectedAfter: Date; limit: number }>
): Promise<string[]> {
	const predicate = machinePredicate(snapshot, MachinePool.MARKETPLACE);
	const rows = await manager.execute<{ id: string }[]>(
		`SELECT target.id
		 FROM machine_snapshot_target target
		 INNER JOIN machine ON machine.id = target."machineId"
		 WHERE target."snapshotRef" = ? AND target.reason = ? AND target."createdAt" < ?
		   AND ${predicate.sql}
		 ORDER BY target."createdAt" ASC, target.id ASC
		 LIMIT ?`,
		[
			ref,
			MachineSnapshotTargetReason.PROPAGATION,
			params.protectedAfter,
			...predicate.bindings,
			params.limit,
		]
	);
	return rows.map(({ id }) => id);
}

export async function activeGeneralSnapshotExists(
	manager: EntityManager,
	ref: string | null | undefined
): Promise<boolean> {
	const [row] = await manager.execute<{ shared: boolean }[]>(
		`SELECT EXISTS (
			SELECT 1 FROM snapshot
			WHERE snapshot.ref = ? AND snapshot.general = true AND snapshot.state = ?
		) AS shared`,
		[ref, SnapshotState.ACTIVE]
	);
	return row?.shared ?? false;
}

export async function foreignPropagationTargetIds(
	manager: EntityManager,
	params: Readonly<{
		ref: string;
		organizationId: string | null;
		limit: number;
	}>
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		`SELECT target.id
		 FROM machine_snapshot_target target
		 INNER JOIN machine ON machine.id = target."machineId"
		 WHERE target."snapshotRef" = ? AND target.reason = ?
		   AND machine."organizationId" IS DISTINCT FROM ?
		 ORDER BY target."createdAt" ASC, target.id ASC
		 LIMIT ?`,
		[
			params.ref,
			MachineSnapshotTargetReason.PROPAGATION,
			params.organizationId,
			params.limit,
		]
	);
	return rows.map(({ id }) => id);
}

export async function untargetedMachineIds(
	manager: EntityManager,
	snapshot: SelectableSnapshot,
	ref: string,
	pool: MachinePool,
	limit: number
): Promise<string[]> {
	const predicate = machinePredicate(snapshot, pool);
	const rows = await manager.execute<{ id: string }[]>(
		`SELECT machine.id
		 FROM machine
		 WHERE ${predicate.sql}
		   AND NOT EXISTS (
		     SELECT 1 FROM machine_snapshot_target target
		     WHERE target."machineId" = machine.id
		       AND target."snapshotRef" = ? AND target.reason = ?
		   )
		 ORDER BY md5(machine.id::text || ?), machine.id ASC
		 LIMIT ?`,
		[
			...predicate.bindings,
			ref,
			MachineSnapshotTargetReason.PROPAGATION,
			ref,
			limit,
		]
	);
	return rows.map(({ id }) => id);
}

export async function eligibleMachineCount(
	manager: EntityManager,
	snapshot: SelectableSnapshot,
	pool: MachinePool
): Promise<number> {
	const predicate = machinePredicate(snapshot, pool);
	const [row] = await manager.execute<{ total: string }[]>(
		`SELECT COUNT(*) AS total FROM machine WHERE ${predicate.sql}`,
		predicate.bindings
	);
	return Number(row?.total ?? 0);
}

export async function targetedMachineCount(
	manager: EntityManager,
	snapshot: SelectableSnapshot,
	ref: string,
	pool: MachinePool,
	createdBefore?: Date
): Promise<number> {
	const predicate = machinePredicate(snapshot, pool);
	const createdAtSql = createdBefore ? 'AND target."createdAt" < ?' : '';
	const [row] = await manager.execute<{ total: string }[]>(
		`SELECT COUNT(*) AS total
		 FROM machine_snapshot_target target
		 INNER JOIN machine ON machine.id = target."machineId"
		 WHERE target."snapshotRef" = ? AND target.reason = ?
		   ${createdAtSql}
		   AND ${predicate.sql}`,
		[
			ref,
			MachineSnapshotTargetReason.PROPAGATION,
			...(createdBefore ? [createdBefore] : []),
			...predicate.bindings,
		]
	);
	return Number(row?.total ?? 0);
}
