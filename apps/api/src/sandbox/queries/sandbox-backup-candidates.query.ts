/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LIVE_JOB_SQL } from '../../machine-job/queries/job-liveness.query';

export const PENDING_BACKUP_CANDIDATES_SQL = `SELECT DISTINCT ON (sandbox."machineId") sandbox.id
	FROM sandbox JOIN machine ON machine.id = sandbox."machineId"
	WHERE sandbox.state = ANY(ARRAY[?]::sandbox_state_enum[]) AND sandbox."backupState" = ?
		AND sandbox."desiredState" <> ? AND machine.state = ?
	ORDER BY sandbox."machineId",
		CASE sandbox.state WHEN ? THEN 1 WHEN ? THEN 2 WHEN ? THEN 3 ELSE 999 END,
		sandbox."lastBackupAt" ASC NULLS FIRST
	LIMIT ?`;

export const IN_PROGRESS_BACKUP_CANDIDATES_SQL = `SELECT sandbox.id FROM sandbox
	JOIN machine ON machine.id = sandbox."machineId"
	WHERE sandbox.state = ANY(ARRAY[?]::sandbox_state_enum[]) AND sandbox."backupState" = ?
		AND sandbox."desiredState" <> ? AND machine.state = ?
		AND (?::varchar IS NULL OR sandbox.id > ?)
	ORDER BY sandbox.id ASC LIMIT ?`;

export const ERRORED_DRAINING_BACKUP_CANDIDATES_SQL = `SELECT sandbox.id FROM sandbox
	JOIN machine ON machine.id = sandbox."machineId"
	WHERE sandbox.state = ? AND sandbox."backupState" = ANY(ARRAY[?]::sandbox_backupstate_enum[])
		AND machine.state = ? AND machine.draining = true
	ORDER BY sandbox."lastBackupAt" ASC NULLS FIRST, sandbox."createdAt" ASC
	LIMIT ?`;

export const STOP_STATE_BACKUP_CANDIDATES_SQL = `SELECT sandbox.id FROM sandbox
	JOIN machine ON machine.id = sandbox."machineId"
	WHERE sandbox.state = ANY(ARRAY[?]::sandbox_state_enum[]) AND sandbox.mode = ?
		AND sandbox."backupState" = ? AND sandbox."desiredState" <> ?
		AND machine.state = ? LIMIT ?`;

export const STALE_BACKUP_CANDIDATES_SQL = `SELECT sandbox.id FROM sandbox
	WHERE sandbox."backupState" = ? AND sandbox."desiredState" <> ? AND sandbox."updatedAt" < ?
		AND NOT EXISTS (
			SELECT 1 FROM job
			WHERE job."resourceType" = ? AND job."resourceId" = sandbox.id
			  AND job.type = ? AND ${LIVE_JOB_SQL}
		)
	ORDER BY sandbox."updatedAt" ASC, sandbox.id ASC LIMIT ?`;

export const DESTROYED_BACKUP_REPOSITORY_CANDIDATES_SQL = `SELECT sandbox.id, sandbox."backupRegistryId" FROM sandbox
	WHERE sandbox.state = ? AND sandbox."backupRegistryId" IS NOT NULL
		AND (?::varchar IS NULL OR sandbox.id > ?)
		AND NOT EXISTS (
			SELECT 1 FROM job
			WHERE job."resourceType" = ? AND job."resourceId" = sandbox.id
			  AND job.type = ? AND ${LIVE_JOB_SQL}
		)
	ORDER BY sandbox.id ASC LIMIT ?`;

export const RETRYABLE_BACKUP_CANDIDATES_SQL = `SELECT id FROM sandbox
	WHERE "backupState" = ? AND "desiredState" <> ? AND "updatedAt" < ?
		AND "backupErrorCode" = ANY(ARRAY[?]::text[])
		AND (?::varchar IS NULL OR id > ?)
	ORDER BY id ASC LIMIT ?`;
