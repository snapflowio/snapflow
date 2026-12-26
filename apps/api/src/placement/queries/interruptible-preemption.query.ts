/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import type { EntityManager } from '@mikro-orm/postgresql';
import type { SqlFragment } from '../../marketplace/queries/machine-eligibility.query';
import { CARD_MACHINE_HOUR_SQL } from '../../marketplace/queries/offer-card-columns.query';

export const PREEMPTION_VICTIMS_SQL = `SELECT workload.id, workload."organizationId" AS "organizationId", workload.name,
		workload."ownerKind" AS "ownerKind", workload."ownerId" AS "ownerId"
	FROM workload
	LEFT JOIN placement_price price ON price."workloadId" = workload.id AND price."endedAt" IS NULL
	LEFT JOIN machine_price_card card ON card.id = price."priceCardId"
	WHERE workload."machineId" = ? AND workload."placementInterruptible"
		AND workload."preemptedAt" IS NULL AND workload.pending = false
		AND workload.state = ? AND workload."desiredState" = ?
		AND workload."runtimeLifecycle" IS NOT NULL
	ORDER BY ${CARD_MACHINE_HOUR_SQL} * card."interruptibleBasisPoints" ASC NULLS FIRST,
		price."startedAt" DESC NULLS LAST, workload.id ASC
	FOR UPDATE OF workload SKIP LOCKED`;

export async function machineFitsGate(
	manager: EntityManager,
	gate: SqlFragment,
	machineId: string
): Promise<boolean> {
	const [row] = await manager.execute<{ fits: boolean }[]>(
		`SELECT ${gate.sql} AS fits FROM machine WHERE machine.id = ?`,
		[...gate.bindings, machineId]
	);
	return row?.fits === true;
}
