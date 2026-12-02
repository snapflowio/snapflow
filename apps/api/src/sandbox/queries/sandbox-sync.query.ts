/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const PENDING_ON_UNAVAILABLE_MACHINE_SQL = `SELECT sandbox.id FROM sandbox
	JOIN machine ON machine.id = sandbox."machineId" AND machine.state <> ?
	WHERE sandbox.pending = true AND sandbox.id > ?
		AND ((sandbox.state = ? AND sandbox."desiredState" = ?)
			OR machine."lastHealthyAt" IS NULL
			OR machine."lastHealthyAt" < NOW() - make_interval(mins => ?))
	ORDER BY sandbox.id ASC LIMIT ?`;

export const ARCHIVE_ON_SILENT_MACHINE_SQL = `SELECT sandbox.id FROM sandbox
	LEFT JOIN machine ON machine.id = sandbox."machineId"
	WHERE sandbox."desiredState" = ?
		AND sandbox.state::text = ANY(ARRAY[?]::text[])
		AND sandbox."backupState"::text = ANY(ARRAY[?]::text[])
		AND (machine.id IS NULL OR (machine.state <> ?
			AND (machine."lastHealthyAt" IS NULL
				OR machine."lastHealthyAt" < NOW() - make_interval(mins => ?))))
	ORDER BY sandbox.id ASC LIMIT ?`;
