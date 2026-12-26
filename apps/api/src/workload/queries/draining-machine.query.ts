/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const OVERDUE_DRAINING_STOP_CANDIDATES_SQL = `SELECT workload.id FROM workload
	WHERE workload."machineId" = ? AND workload.state = ? AND workload."desiredState" = ?
		AND COALESCE((workload."stopRequest"->>'force')::boolean, false) = false
		AND workload."stateChangedAt" < NOW() - INTERVAL '1 second' * (
			COALESCE(
				(workload."stopRequest"->>'gracePeriodSeconds')::integer,
				(
					SELECT MAX((container->'workload'->>'stopGracePeriodSeconds')::integer)
					FROM jsonb_array_elements(workload."runtimeSpec"->'pod'->'containers') AS container
				),
				?
			) + ?
		)
	ORDER BY workload.id ASC LIMIT ?`;
