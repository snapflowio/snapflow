/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Machine } from '../../machine/entities/machine.entity';
import { MachineSnapshotTargetReason } from '../../machine/enums/machine-snapshot-target-reason.enum';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { Job } from '../../machine-job/entities/job.entity';
import { JobStatus } from '../../machine-job/enums/job-status.enum';
import { JobType } from '../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';
import {
	LIVE_JOB_FILTER,
	UNSETTLED_JOB_PROJECTIONS,
} from '../../machine-job/queries/job-liveness.query';
import type { Snapshot } from '../entities/snapshot.entity';
import { SnapshotState } from '../enums/snapshot-state.enum';

const STALE_ACTIVE_SNAPSHOTS_SQL = `SELECT snapshot.id FROM snapshot
	WHERE snapshot.general = false AND snapshot.state = ?
		AND (snapshot."lastUsedAt" IS NULL OR snapshot."lastUsedAt" < now() - make_interval(mins => ?))
		AND snapshot."createdAt" < now() - make_interval(mins => ?)
		AND NOT EXISTS (
			SELECT 1 FROM snapshot active_snapshot
			WHERE active_snapshot.ref = snapshot.ref AND active_snapshot.state = ?
				AND (active_snapshot."lastUsedAt" >= now() - make_interval(mins => ?)
					OR active_snapshot."createdAt" >= now() - make_interval(mins => ?))
		)
	LIMIT ?`;

const SETTLED_REMOVING_SNAPSHOTS_SQL = `SELECT snapshot.id FROM snapshot
	WHERE snapshot.state = ?
	  AND NOT EXISTS (
	    SELECT 1 FROM job
	    WHERE job."machineId" = snapshot."initialMachineId"::uuid
	      AND job."resourceType" = ?
	      AND job.type IN (?, ?)
	      AND job."completedAt" IS NULL
	      AND job."resourceId" IN (snapshot.ref, snapshot."buildInfoSnapshotRef")
	  )
	  AND NOT EXISTS (
	    SELECT 1 FROM job capture
	    WHERE capture."machineId" = snapshot."initialMachineId"::uuid
	      AND capture."resourceType" = ?
	      AND capture.type = ?
	      AND capture."completedAt" IS NULL
	      AND capture.payload->'snapshotSandbox'->>'reference' = snapshot.ref
	  )
	ORDER BY snapshot."createdAt" ASC, snapshot.id ASC LIMIT ?`;

const ACTIVE_ORGANIZATION_SNAPSHOTS_SQL = `SELECT snapshot.id FROM snapshot
	JOIN organization ON organization.id = snapshot."organizationId"
	WHERE snapshot.state = ? AND snapshot.ref IS NOT NULL
	  AND organization."deletedAt" IS NULL
	  AND NOT (organization.suspended AND (organization."suspendedUntil" IS NULL OR organization."suspendedUntil" > CURRENT_TIMESTAMP))
	ORDER BY snapshot."createdAt" ASC, snapshot.id ASC LIMIT ? OFFSET ?`;

const UNUSED_PROPAGATION_TARGETS_SQL = `SELECT target.id FROM machine_snapshot_target target
	WHERE target.reason = ?
	  AND NOT EXISTS (
	    SELECT 1 FROM snapshot
	    WHERE snapshot.ref = target."snapshotRef" AND snapshot.state = ?
	  )
	LIMIT ?`;

const STALE_BUILD_CACHE_TARGETS_SQL = `SELECT target.id FROM machine_snapshot_target target
	LEFT JOIN build_info ON build_info."snapshotRef" = target."snapshotRef"
	WHERE target.reason = ?
	  AND (build_info."snapshotRef" IS NULL
	    OR build_info."lastUsedAt" < now() - make_interval(days => ?))
	LIMIT ?`;

const DECOMMISSIONED_MACHINES_WITH_SNAPSHOTS_SQL = `SELECT machine.id FROM machine
	WHERE machine.state = ?
	  AND (
	    EXISTS (SELECT 1 FROM snapshot_machine WHERE snapshot_machine."machineId" = machine.id)
	    OR EXISTS (SELECT 1 FROM machine_snapshot_target target WHERE target."machineId" = machine.id)
	  )
	LIMIT ?`;

type IdRow = Pick<Snapshot, 'id'>;

function ids(rows: readonly IdRow[]): string[] {
	return rows.map(({ id }) => id);
}

export async function staleActiveSnapshotIds(
	manager: EntityManager,
	params: Readonly<{ idleMinutes: number; limit: number }>
): Promise<string[]> {
	return ids(
		await manager.execute<IdRow[]>(STALE_ACTIVE_SNAPSHOTS_SQL, [
			SnapshotState.ACTIVE,
			params.idleMinutes,
			params.idleMinutes,
			SnapshotState.ACTIVE,
			params.idleMinutes,
			params.idleMinutes,
			params.limit,
		])
	);
}

export async function settledRemovingSnapshotIds(
	manager: EntityManager,
	limit: number
): Promise<string[]> {
	return ids(
		await manager.execute<IdRow[]>(SETTLED_REMOVING_SNAPSHOTS_SQL, [
			SnapshotState.REMOVING,
			ResourceType.SNAPSHOT,
			JobType.BUILD_SNAPSHOT,
			JobType.PUBLISH_SNAPSHOT,
			ResourceType.SANDBOX,
			JobType.SNAPSHOT_SANDBOX,
			limit,
		])
	);
}

const PUBLICATION_JOB_TYPES: readonly JobType[] = [
	JobType.INSPECT_SNAPSHOT_IN_REGISTRY,
	JobType.PUBLISH_SNAPSHOT,
	JobType.BUILD_SNAPSHOT,
];

const LEASED_OR_UNPROJECTED_JOB_FILTER = {
	$or: [
		{ status: JobStatus.IN_PROGRESS },
		{ projectionStatus: { $in: [...UNSETTLED_JOB_PROJECTIONS] } },
	],
} satisfies FilterQuery<Job>;

export async function hasLivePublicationJob(
	manager: EntityManager,
	snapshot: Pick<Snapshot, 'id' | 'ref' | 'buildInfo' | 'initialMachineId'>
): Promise<boolean> {
	if (!snapshot.initialMachineId) return false;
	const resourceIds = [
		snapshot.id,
		snapshot.ref,
		snapshot.buildInfo?.snapshotRef,
	].filter((resourceId): resourceId is string => Boolean(resourceId));
	const machine = await manager.findOne(
		Machine,
		{ id: snapshot.initialMachineId },
		{ fields: ['state'] }
	);
	const live = await manager.count(Job, {
		machineId: snapshot.initialMachineId,
		resourceType: ResourceType.SNAPSHOT,
		resourceId: { $in: resourceIds },
		type: { $in: [...PUBLICATION_JOB_TYPES] },
		...(machine?.state === MachineState.READY
			? LIVE_JOB_FILTER
			: LEASED_OR_UNPROJECTED_JOB_FILTER),
	});
	return live > 0;
}

export async function activeOrganizationSnapshotIds(
	manager: EntityManager,
	params: Readonly<{ limit: number; skip: number }>
): Promise<string[]> {
	return ids(
		await manager.execute<IdRow[]>(ACTIVE_ORGANIZATION_SNAPSHOTS_SQL, [
			SnapshotState.ACTIVE,
			params.limit,
			params.skip,
		])
	);
}

export async function unusedPropagationTargetIds(
	manager: EntityManager,
	limit: number
): Promise<string[]> {
	return ids(
		await manager.execute<IdRow[]>(UNUSED_PROPAGATION_TARGETS_SQL, [
			MachineSnapshotTargetReason.PROPAGATION,
			SnapshotState.ACTIVE,
			limit,
		])
	);
}

export async function staleBuildCacheTargetIds(
	manager: EntityManager,
	params: Readonly<{ idleDays: number; limit: number }>
): Promise<string[]> {
	return ids(
		await manager.execute<IdRow[]>(STALE_BUILD_CACHE_TARGETS_SQL, [
			MachineSnapshotTargetReason.BUILD_CACHE,
			params.idleDays,
			params.limit,
		])
	);
}

export async function decommissionedMachineIdsWithSnapshots(
	manager: EntityManager,
	limit: number
): Promise<string[]> {
	return ids(
		await manager.execute<IdRow[]>(DECOMMISSIONED_MACHINES_WITH_SNAPSHOTS_SQL, [
			MachineState.DECOMMISSIONED,
			limit,
		])
	);
}
