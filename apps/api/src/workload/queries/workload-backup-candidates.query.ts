/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LIVE_JOB_SQL } from '../../machine-job/queries/job-liveness.query';
import { STORAGE_FUNDED_SQL } from './storage-funding.query';

export const PENDING_BACKUP_CANDIDATES_SQL = `SELECT DISTINCT ON (workload."machineId") workload.id
	FROM workload JOIN machine ON machine.id = workload."machineId"
	WHERE workload.state = ANY(ARRAY[?]::workload_state_enum[]) AND workload."backupState" = ?
		AND workload."desiredState" <> ? AND machine.state = ?
	ORDER BY workload."machineId",
		CASE workload.state WHEN ? THEN 1 WHEN ? THEN 2 WHEN ? THEN 3 ELSE 999 END,
		workload."lastBackupAt" ASC NULLS FIRST
	LIMIT ?`;

export const IN_PROGRESS_BACKUP_CANDIDATES_SQL = `SELECT workload.id FROM workload
	JOIN machine ON machine.id = workload."machineId"
	WHERE workload.state = ANY(ARRAY[?]::workload_state_enum[]) AND workload."backupState" = ?
		AND workload."desiredState" <> ? AND machine.state = ?
		AND (?::varchar IS NULL OR workload.id > ?)
	ORDER BY workload.id ASC LIMIT ?`;

export const ERRORED_DRAINING_BACKUP_CANDIDATES_SQL = `SELECT workload.id FROM workload
	JOIN machine ON machine.id = workload."machineId"
	WHERE workload."ownerKind" = ? AND workload.state = ? AND workload."backupState" = ANY(ARRAY[?]::workload_backupstate_enum[])
		AND machine.state = ? AND machine.draining = true
	ORDER BY workload."lastBackupAt" ASC NULLS FIRST, workload."createdAt" ASC
	LIMIT ?`;

export const STOP_STATE_BACKUP_CANDIDATES_SQL = `SELECT workload.id FROM workload
	JOIN machine ON machine.id = workload."machineId"
	WHERE workload."ownerKind" = ? AND workload.state = ANY(ARRAY[?]::workload_state_enum[])
		AND workload.mode = ?
		AND workload."backupState" = ? AND workload."desiredState" <> ?
		AND machine.state = ? AND ${STORAGE_FUNDED_SQL} LIMIT ?`;

export const STALE_BACKUP_CANDIDATES_SQL = `SELECT workload.id FROM workload
	WHERE workload."backupState" = ? AND workload."desiredState" <> ? AND workload."updatedAt" < ?
		AND NOT EXISTS (
			SELECT 1 FROM job
			WHERE job."resourceType" = ? AND job."resourceId" = workload.id
			  AND job.type = ? AND ${LIVE_JOB_SQL}
		)
	ORDER BY workload."updatedAt" ASC, workload.id ASC LIMIT ?`;

export const DESTROYED_BACKUP_REPOSITORY_CANDIDATES_SQL = `SELECT workload.id, workload."backupRegistryId" FROM workload
	WHERE workload.state = ? AND workload."backupRegistryId" IS NOT NULL
		AND (?::varchar IS NULL OR workload.id > ?)
		AND NOT EXISTS (
			SELECT 1 FROM job
			WHERE job."resourceType" = ? AND job."resourceId" = workload.id
			  AND job.type = ? AND ${LIVE_JOB_SQL}
		)
	ORDER BY workload.id ASC LIMIT ?`;

export const RETRYABLE_BACKUP_CANDIDATES_SQL = `SELECT id FROM workload
	WHERE "backupState" = ? AND "desiredState" <> ? AND "updatedAt" < ?
		AND "backupErrorCode" = ANY(ARRAY[?]::text[])
		AND (?::varchar IS NULL OR id > ?)
	ORDER BY id ASC LIMIT ?`;
