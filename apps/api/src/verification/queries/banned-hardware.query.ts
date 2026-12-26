/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { FingerprintDigest } from '../utils/inventory-digest.util';

const COMPONENT_PAIR_PLACEHOLDER = '(?, ?)';
const COMPONENT_PAIR_SEPARATOR = ', ';

export interface BannedHardwareMatch {
	id: string;
	machineId: string | null;
}

export async function bannedHardwareMatches(
	manager: EntityManager,
	fingerprints: readonly FingerprintDigest[]
): Promise<BannedHardwareMatch[]> {
	if (fingerprints.length === 0) return [];
	const pairs = fingerprints
		.map(() => COMPONENT_PAIR_PLACEHOLDER)
		.join(COMPONENT_PAIR_SEPARATOR);
	return manager.execute<BannedHardwareMatch[]>(
		`SELECT id, "machineId" FROM banned_hardware
		  WHERE (kind, "valueDigest") IN (${pairs})`,
		fingerprints.flatMap(({ kind, valueDigest }) => [kind, valueDigest])
	);
}

export async function banMachineHardware(
	manager: EntityManager,
	ban: {
		machineId: string;
		reason: string;
		abuseCaseId: string | null;
		verificationReviewId: string | null;
		bannedBy: string;
		reviewAt: Date;
	}
): Promise<number> {
	const rows = await manager.execute<{ id: string }[]>(
		`INSERT INTO banned_hardware
			(kind, "valueDigest", "machineId", reason, "abuseCaseId", "verificationReviewId", "bannedBy", "reviewAt")
		 SELECT component.kind, component."valueDigest", component."machineId", ?, ?, ?, ?, ?
		   FROM machine_fingerprint_component component
		  WHERE component."machineId" = ?
		 ON CONFLICT (kind, "valueDigest") DO NOTHING
		 RETURNING id`,
		[
			ban.reason,
			ban.abuseCaseId,
			ban.verificationReviewId,
			ban.bannedBy,
			ban.reviewAt,
			ban.machineId,
		]
	);
	return rows.length;
}
