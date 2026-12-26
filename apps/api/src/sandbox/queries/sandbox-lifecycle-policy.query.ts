/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ARCHIVE_BACKUP_REACHABLE_SQL } from '../../workload/queries/workload-lifecycle-policy.query';

export const AUTO_STOP_CANDIDATES_SQL = `SELECT workload.id, sandbox."autoDeleteInterval" AS "autoDeleteInterval" FROM sandbox
	JOIN workload ON workload.id = sandbox."workloadId"
	JOIN workload_last_activity activity ON activity."workloadId" = workload.id
	JOIN machine ON machine.id = workload."machineId" AND machine.state = ?
	WHERE workload.state = ?
		AND workload."desiredState" = ? AND workload.pending = false
		AND sandbox."autoStopInterval" <> 0
		AND activity."lastActivityAt" < NOW() - INTERVAL '1 minute' * sandbox."autoStopInterval"
	ORDER BY workload."lastBackupAt" ASC, workload.id ASC LIMIT ?`;

export const AUTO_ARCHIVE_CANDIDATES_SQL = `SELECT workload.id FROM sandbox
	JOIN workload ON workload.id = sandbox."workloadId"
	JOIN workload_last_activity activity ON activity."workloadId" = workload.id
	LEFT JOIN organization_limits limits ON limits."organizationId" = workload."organizationId"
	WHERE workload.state = ? AND workload."desiredState" = ? AND workload.pending = false
		AND ${ARCHIVE_BACKUP_REACHABLE_SQL}
		AND workload."organizationId" <> ALL(ARRAY[?]::uuid[])
		AND activity."lastActivityAt" < NOW() - INTERVAL '1 minute' * COALESCE(
			NULLIF(sandbox."autoArchiveInterval", ?),
			COALESCE(limits."archiveAfterStoppedDays", ?) * ?
		)
	ORDER BY workload."lastBackupAt" ASC, workload.id ASC LIMIT ?`;

export const OFFLINE_MACHINE_EPHEMERAL_DELETE_CANDIDATES_SQL = `SELECT workload.id FROM sandbox
	JOIN workload ON workload.id = sandbox."workloadId"
	JOIN machine ON machine.id = workload."machineId"
	WHERE workload.state = ? AND workload.pending = false
		AND sandbox."autoDeleteInterval" = ?
		AND NOT workload."abuseHold"
		AND COALESCE(machine."lastHealthyAt", machine."createdAt")
			< NOW() - INTERVAL '1 minute' * ?
	ORDER BY workload.id ASC LIMIT ?`;

export const AUTO_DELETE_CANDIDATES_SQL = `SELECT workload.id FROM sandbox
	JOIN workload ON workload.id = sandbox."workloadId"
	LEFT JOIN machine ON machine.id = workload."machineId"
	WHERE workload.pending = false
		AND (
			(workload.state = ? AND workload."desiredState" = ? AND machine.state = ?)
			OR (workload.state = ? AND workload."desiredState" = ?)
		)
		AND sandbox."autoDeleteInterval" >= 0
		AND NOT workload."abuseHold"
		AND NOT EXISTS (
			SELECT 1 FROM abuse_case
			WHERE abuse_case."ownerKind" = workload."ownerKind"
				AND abuse_case."ownerId" = workload."ownerId"
				AND abuse_case."resolvedAt" > NOW() - INTERVAL '1 minute' * sandbox."autoDeleteInterval"
		)
		AND NOT (workload."terminationReason" = ANY(ARRAY[?]::workload_termination_reason_enum[]) AND sandbox."autoDeleteInterval" = ?)
		AND sandbox."stoppedAt" < NOW() - INTERVAL '1 minute' * sandbox."autoDeleteInterval"
	ORDER BY sandbox."stoppedAt" ASC, workload.id ASC LIMIT ?`;
