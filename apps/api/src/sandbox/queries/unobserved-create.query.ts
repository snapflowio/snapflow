/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const UNOBSERVED_CREATE_CANDIDATES_SQL = `
SELECT sandbox.id
FROM sandbox
INNER JOIN machine ON machine.id = sandbox."machineId"
INNER JOIN sandbox_placement placement
	ON placement."sandboxId" = sandbox.id AND placement."releasedAt" IS NULL
LEFT JOIN sandbox_observed_status observed
	ON observed."sandboxId" = sandbox.id
	AND observed."assignmentGeneration" = placement."assignmentGeneration"
WHERE sandbox.state = ?
	AND sandbox."desiredState" = ?
	AND sandbox.pending = true
	AND sandbox.gpu = 0
	AND sandbox.volumes = '[]'::jsonb
	AND sandbox."linkedSandboxId" IS NULL
	AND sandbox."updatedAt" <= ?
	AND observed."sandboxId" IS NULL
	AND NOT EXISTS (SELECT 1 FROM sandbox_fork fork WHERE fork."childId" = sandbox.id)
	AND (machine.state <> ? OR machine."sessionExpiresAt" IS NULL OR machine."sessionExpiresAt" <= ?)
	AND (?::varchar IS NULL OR sandbox.id > ?)
ORDER BY sandbox.id ASC
LIMIT ?`;
