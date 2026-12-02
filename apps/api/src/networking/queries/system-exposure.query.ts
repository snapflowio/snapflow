/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { SandboxDesiredState } from '../../sandbox/enums/sandbox-desired-state.enum';
import { EXPOSURE_KIND } from '../constants/exposure.constants';
import { NETWORK_PROTOCOL } from '../constants/networking.constants';

const SANDBOXES_MISSING_SYSTEM_EXPOSURES_SQL = `SELECT sandbox.id
	FROM "sandbox" sandbox
	WHERE sandbox."desiredState" <> ?
		AND ((
			SELECT COUNT(DISTINCT exposure."systemService")
			FROM "sandbox_exposure" exposure
			WHERE exposure."sandboxId" = sandbox.id
				AND exposure.kind = ?
		) < ? OR EXISTS (
			SELECT 1
			FROM "sandbox_exposure" exposure
			WHERE exposure."sandboxId" = sandbox.id
				AND exposure.kind = ?
				AND exposure.protocol = ?
				AND (
					exposure.policy -> 'allowedOrigins' <> CAST(? AS jsonb)
					OR exposure.policy ->> 'allowCredentials' <> 'true'
					OR exposure.policy ->> 'forceHttps' <> ?
				)
		))
	ORDER BY sandbox."createdAt" ASC
	LIMIT ?`;

export async function sandboxIdsMissingSystemExposures(
	manager: EntityManager,
	expected: {
		serviceCount: number;
		dashboardOrigin: string;
		forceHttps: boolean;
		limit: number;
	}
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		SANDBOXES_MISSING_SYSTEM_EXPOSURES_SQL,
		[
			SandboxDesiredState.DESTROYED,
			EXPOSURE_KIND.SYSTEM,
			expected.serviceCount,
			EXPOSURE_KIND.SYSTEM,
			NETWORK_PROTOCOL.HTTP,
			JSON.stringify([expected.dashboardOrigin]),
			String(expected.forceHttps),
			expected.limit,
		]
	);
	return rows.map(({ id }) => id);
}
