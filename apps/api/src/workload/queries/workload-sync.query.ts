/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const PENDING_ON_UNAVAILABLE_MACHINE_SQL = `SELECT workload.id FROM workload
	JOIN machine ON machine.id = workload."machineId" AND machine.state <> ?
	WHERE workload.pending = true AND workload.id > ?
		AND ((workload.state = ? AND workload."desiredState" = ?)
			OR machine."lastHealthyAt" IS NULL
			OR machine."lastHealthyAt" < NOW() - make_interval(mins => ?))
	ORDER BY workload.id ASC LIMIT ?`;

export const ARCHIVE_ON_SILENT_MACHINE_SQL = `SELECT workload.id FROM workload
	LEFT JOIN machine ON machine.id = workload."machineId"
	WHERE workload."desiredState" = ?
		AND workload.state::text = ANY(ARRAY[?]::text[])
		AND workload."backupState"::text = ANY(ARRAY[?]::text[])
		AND (machine.id IS NULL OR (machine.state <> ?
			AND (machine."lastHealthyAt" IS NULL
				OR machine."lastHealthyAt" < NOW() - make_interval(mins => ?))))
	ORDER BY workload.id ASC LIMIT ?`;
