/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { addMilliseconds } from '../../common/utils/time.util';
import { CONTROL_PLANE_LIVENESS } from '../constants/control-plane-liveness.constants';

export interface ControlPlaneWindow {
	from: Date;
	to: Date;
}

const BEAT_SQL = `WITH extended AS (
		UPDATE control_plane_liveness SET "lastSeenAt" = transaction_timestamp()
		WHERE "lastSeenAt" >= transaction_timestamp() - (? * interval '1 millisecond')
		RETURNING id
	),
	pruned AS (
		DELETE FROM control_plane_liveness
		WHERE "lastSeenAt" < transaction_timestamp() - (? * interval '1 millisecond')
	)
	INSERT INTO control_plane_liveness ("startedAt", "lastSeenAt")
	SELECT transaction_timestamp(), transaction_timestamp()
	WHERE NOT EXISTS (SELECT 1 FROM extended)`;

const LIVE_THROUGHOUT_SQL = `SELECT EXISTS (
		SELECT 1 FROM control_plane_liveness span
		WHERE span."startedAt" <= ?::timestamptz AND span."lastSeenAt" >= ?::timestamptz
	) AS live`;

export async function beatControlPlaneLiveness(
	manager: EntityManager
): Promise<void> {
	await manager.execute(BEAT_SQL, [
		CONTROL_PLANE_LIVENESS.toleranceMilliseconds,
		CONTROL_PLANE_LIVENESS.retentionMilliseconds,
	]);
}

export async function controlPlaneInterrupted(
	manager: EntityManager,
	window: ControlPlaneWindow
): Promise<boolean> {
	const [row] = await manager.execute<{ live: boolean }[]>(
		LIVE_THROUGHOUT_SQL,
		[
			window.from,
			addMilliseconds(window.to, -CONTROL_PLANE_LIVENESS.toleranceMilliseconds),
		]
	);
	return row?.live !== true;
}
