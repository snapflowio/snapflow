/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const AUTO_STOP_CANDIDATES_SQL = `SELECT sandbox.id FROM sandbox
	JOIN sandbox_last_activity activity ON activity."sandboxId" = sandbox.id
	JOIN machine ON machine.id = sandbox."machineId" AND machine.state = ?
	WHERE sandbox.state = ?
		AND sandbox."desiredState" = ? AND sandbox.pending = false
		AND sandbox."autoStopInterval" <> 0
		AND activity."lastActivityAt" < NOW() - INTERVAL '1 minute' * sandbox."autoStopInterval"
	ORDER BY sandbox."lastBackupAt" ASC, sandbox.id ASC LIMIT ?`;

const ARCHIVE_BACKUP_REACHABLE_SQL = `(sandbox."backupState" = ?
	OR EXISTS (SELECT 1 FROM machine
		WHERE machine.id = sandbox."machineId" AND machine.state = ?))`;

export const PREEMPTION_CANDIDATES_SQL = `SELECT sandbox.id FROM sandbox
	WHERE sandbox."preemptedAt" IS NOT NULL AND sandbox.pending = false
		AND ((sandbox.state = ? AND sandbox."desiredState" = ?)
			OR (sandbox.state = ? AND sandbox."desiredState" = ?
				AND ${ARCHIVE_BACKUP_REACHABLE_SQL}))
	ORDER BY sandbox."preemptedAt" ASC, sandbox.id ASC LIMIT ?`;

export const AUTO_ARCHIVE_CANDIDATES_SQL = `SELECT sandbox.id FROM sandbox
	JOIN sandbox_last_activity activity ON activity."sandboxId" = sandbox.id
	LEFT JOIN organization_limits limits ON limits."organizationId" = sandbox."organizationId"
	WHERE sandbox.state = ? AND sandbox."desiredState" = ? AND sandbox.pending = false
		AND ${ARCHIVE_BACKUP_REACHABLE_SQL}
		AND sandbox."organizationId" <> ALL(ARRAY[?]::uuid[])
		AND activity."lastActivityAt" < NOW() - INTERVAL '1 minute' * COALESCE(
			NULLIF(sandbox."autoArchiveInterval", ?),
			COALESCE(limits."archiveAfterStoppedDays", ?) * ?
		)
	ORDER BY sandbox."lastBackupAt" ASC, sandbox.id ASC LIMIT ?`;

export const OFFLINE_MACHINE_UNAVAILABLE_CANDIDATES_SQL = `SELECT sandbox.id FROM sandbox
	JOIN machine ON machine.id = sandbox."machineId"
	WHERE sandbox.state = ? AND sandbox."desiredState" = ?
		AND sandbox.pending = false AND machine.state <> ?
		AND COALESCE(machine."lastHealthyAt", machine."createdAt")
			< NOW() - INTERVAL '1 minute' * ?
	ORDER BY sandbox.id ASC LIMIT ?`;

export const OFFLINE_MACHINE_EPHEMERAL_DELETE_CANDIDATES_SQL = `SELECT sandbox.id FROM sandbox
	JOIN machine ON machine.id = sandbox."machineId"
	WHERE sandbox.state = ? AND sandbox.pending = false
		AND sandbox."autoDeleteInterval" = ?
		AND COALESCE(machine."lastHealthyAt", machine."createdAt")
			< NOW() - INTERVAL '1 minute' * ?
	ORDER BY sandbox.id ASC LIMIT ?`;

export const OFFLINE_MACHINE_ARCHIVE_CANDIDATES_SQL = `SELECT sandbox.id FROM sandbox
	JOIN machine ON machine.id = sandbox."machineId"
	WHERE sandbox.state = ? AND sandbox."desiredState" = ?
		AND sandbox.pending = false AND sandbox."backupState" = ?
		AND COALESCE(machine."lastHealthyAt", machine."createdAt")
			< NOW() - INTERVAL '1 minute' * ?
	ORDER BY sandbox.id ASC LIMIT ?`;

export const AUTO_DELETE_CANDIDATES_SQL = `SELECT sandbox.id FROM sandbox
	JOIN sandbox_last_activity activity ON activity."sandboxId" = sandbox.id
	JOIN machine ON machine.id = sandbox."machineId" AND machine.state = ?
	WHERE sandbox.state = ?
		AND sandbox."desiredState" = ? AND sandbox.pending = false
		AND sandbox."autoDeleteInterval" >= 0
		AND NOT (sandbox."terminationReason" = ANY(ARRAY[?]::sandbox_termination_reason_enum[]) AND sandbox."autoDeleteInterval" = ?)
		AND activity."lastActivityAt" < NOW() - INTERVAL '1 minute' * sandbox."autoDeleteInterval"
	ORDER BY activity."lastActivityAt" ASC, sandbox.id ASC LIMIT ?`;

export const ORPHANED_LINKED_FOLLOWER_CANDIDATES_SQL = `SELECT follower.id FROM sandbox follower
	LEFT JOIN sandbox linked_owner ON linked_owner.id = follower."linkedSandboxId"
	WHERE follower."linkedSandboxId" IS NOT NULL
		AND follower."desiredState" <> ? AND follower.pending = false
		AND (linked_owner.id IS NULL OR linked_owner."desiredState" = ?)
	ORDER BY follower.id ASC LIMIT ?`;
