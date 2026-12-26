/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { BudgetedLogSourceKind } from '../types/log-source.types';

const TODAY = `(transaction_timestamp() AT TIME ZONE 'UTC')::date`;

const STORED_TODAY_SQL = `
	SELECT ${TODAY}::text AS day,
		COALESCE(sum(bytes), 0) AS bytes,
		COALESCE(sum(bytes) FILTER (WHERE "machineId" = ?), 0) AS "machineBytes",
		count(*) FILTER (WHERE "machineId" <> ?) + 1 AS machines
	FROM log_volume
	WHERE "organizationId" = ? AND "sourceKind" = ? AND day = ${TODAY}`;

const ADD_STORED_SQL = `
	INSERT INTO log_volume ("organizationId", day, "sourceKind", "machineId", bytes)
	VALUES (?, ${TODAY}, ?, ?, ?)
	ON CONFLICT ("organizationId", day, "sourceKind", "machineId")
	DO UPDATE SET bytes = log_volume.bytes + excluded.bytes`;

export interface LogVolumeKey {
	organizationId: string;
	kind: BudgetedLogSourceKind;
	machineId: string;
}

export interface LogVolumeAddition extends LogVolumeKey {
	bytes: number;
}

export interface StoredLogVolume {
	day: string;
	bytes: number;
	machineBytes: number;
	machines: number;
}

export async function logVolumeToday(
	manager: EntityManager,
	{ organizationId, kind, machineId }: LogVolumeKey
): Promise<StoredLogVolume> {
	const [row] = await manager.execute<Record<keyof StoredLogVolume, string>[]>(
		STORED_TODAY_SQL,
		[machineId, machineId, organizationId, kind]
	);
	return {
		day: row.day,
		bytes: Number(row.bytes),
		machineBytes: Number(row.machineBytes),
		machines: Number(row.machines),
	};
}

export async function addLogVolume(
	manager: EntityManager,
	{ organizationId, kind, machineId, bytes }: LogVolumeAddition
): Promise<void> {
	await manager.execute(ADD_STORED_SQL, [
		organizationId,
		kind,
		machineId,
		bytes,
	]);
}
