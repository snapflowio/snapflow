/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const UNOBSERVED_CREATE_CANDIDATES_SQL = `
SELECT workload.id
FROM workload
INNER JOIN machine ON machine.id = workload."machineId"
INNER JOIN workload_placement placement
	ON placement."workloadId" = workload.id AND placement."releasedAt" IS NULL
LEFT JOIN workload_observed_status observed
	ON observed."workloadId" = workload.id
	AND observed."assignmentGeneration" = placement."assignmentGeneration"
WHERE workload.state = ?
	AND workload."desiredState" = ?
	AND workload.pending = true
	AND workload.gpu = 0
	AND workload.volumes = '[]'::jsonb
	AND workload."updatedAt" <= ?
	AND observed."workloadId" IS NULL
	AND NOT EXISTS (SELECT 1 FROM sandbox_fork fork WHERE fork."childId" = workload.id)
	AND (machine.state <> ? OR machine."sessionExpiresAt" IS NULL OR machine."sessionExpiresAt" <= ?)
	AND (?::varchar IS NULL OR workload.id > ?)
ORDER BY workload.id ASC
LIMIT ?`;
