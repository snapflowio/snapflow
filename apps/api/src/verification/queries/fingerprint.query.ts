/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MachineState } from '../../machine/enums/machine-state.enum';
import type { FingerprintDigest } from '../utils/inventory-digest.util';

const FINGERPRINT_PAIR_PLACEHOLDER = '(?, ?)';
const FINGERPRINT_PAIR_SEPARATOR = ', ';

export async function machinesSharingFingerprints(
	manager: EntityManager,
	machineId: string,
	fingerprints: readonly FingerprintDigest[]
): Promise<string[]> {
	if (fingerprints.length === 0) return [];
	const pairs = fingerprints
		.map(() => FINGERPRINT_PAIR_PLACEHOLDER)
		.join(FINGERPRINT_PAIR_SEPARATOR);
	const rows = await manager.execute<{ machineId: string }[]>(
		`SELECT DISTINCT component."machineId" AS "machineId"
		   FROM "machine_fingerprint_component" component
		   JOIN "machine" machine ON machine.id = component."machineId"
		  WHERE (component.kind, component."valueDigest") IN (${pairs})
		    AND component."machineId" <> ?
		    AND machine.state <> ?`,
		[
			...fingerprints.flatMap(({ kind, valueDigest }) => [kind, valueDigest]),
			machineId,
			MachineState.DECOMMISSIONED,
		]
	);
	return rows.map((row) => row.machineId);
}

export async function machinesSharingStoredFingerprints(
	manager: EntityManager,
	machineId: string
): Promise<string[]> {
	const rows = await manager.execute<{ machineId: string }[]>(
		`SELECT DISTINCT other."machineId" AS "machineId"
		   FROM "machine_fingerprint_component" own
		   JOIN "machine_fingerprint_component" other
		     ON other.kind = own.kind
		    AND other."valueDigest" = own."valueDigest"
		    AND other."machineId" <> own."machineId"
		   JOIN "machine" machine ON machine.id = other."machineId"
		  WHERE own."machineId" = ?
		    AND machine.state <> ?`,
		[machineId, MachineState.DECOMMISSIONED]
	);
	return rows.map((row) => row.machineId);
}

export async function clearFingerprintPairing(
	manager: EntityManager,
	machineId: string,
	partnerIds: readonly string[]
): Promise<void> {
	if (partnerIds.length === 0) return;
	await manager.execute(
		`UPDATE "machine"
		    SET "fingerprintClearedMachineIds" = array_append("fingerprintClearedMachineIds", ?::uuid)
		  WHERE id = ANY(ARRAY[?]::uuid[])
		    AND NOT (?::uuid = ANY("fingerprintClearedMachineIds"))`,
		[machineId, [...partnerIds], machineId]
	);
}
