/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const ARCHIVE_BACKUP_REACHABLE_SQL = `(workload."backupState" = ?
	OR EXISTS (SELECT 1 FROM machine
		WHERE machine.id = workload."machineId" AND machine.state = ?))`;

export const PREEMPTED_ARCHIVE_CANDIDATES_SQL = `SELECT workload.id FROM workload
	WHERE workload."preemptedAt" IS NOT NULL AND workload.pending = false
		AND workload."ownerKind" = ? AND workload.state = ? AND workload."desiredState" = ?
		AND ${ARCHIVE_BACKUP_REACHABLE_SQL}
	ORDER BY workload."preemptedAt" ASC, workload.id ASC LIMIT ?`;

export const OFFLINE_MACHINE_UNAVAILABLE_CANDIDATES_SQL = `SELECT workload.id FROM workload
	JOIN machine ON machine.id = workload."machineId"
	WHERE workload.state = ? AND workload."desiredState" = ?
		AND workload.pending = false AND machine.state <> ?
		AND COALESCE(machine."lastHealthyAt", machine."createdAt")
			< NOW() - INTERVAL '1 minute' * ?
	ORDER BY workload.id ASC LIMIT ?`;

export const OFFLINE_MACHINE_ARCHIVE_CANDIDATES_SQL = `SELECT workload.id FROM workload
	JOIN machine ON machine.id = workload."machineId"
	WHERE workload."ownerKind" = ? AND workload.state = ? AND workload."desiredState" = ?
		AND workload.pending = false AND workload."backupState" = ?
		AND COALESCE(machine."lastHealthyAt", machine."createdAt")
			< NOW() - INTERVAL '1 minute' * ?
	ORDER BY workload.id ASC LIMIT ?`;
