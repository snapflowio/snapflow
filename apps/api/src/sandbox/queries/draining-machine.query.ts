/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const OVERDUE_DRAINING_STOP_CANDIDATES_SQL = `SELECT sandbox.id FROM sandbox
	WHERE sandbox."machineId" = ? AND sandbox.state = ? AND sandbox."desiredState" = ?
		AND COALESCE((sandbox."runtimeDirectives"->>'forceStop')::boolean, false) = false
		AND sandbox."stateChangedAt" < NOW() - INTERVAL '1 second' * (
			COALESCE(
				(sandbox."runtimeDirectives"->>'stopGracePeriodSeconds')::integer,
				(sandbox.workload->>'stopGracePeriodSeconds')::integer,
				?
			) + ?
		)
	ORDER BY sandbox.id ASC LIMIT ?`;
