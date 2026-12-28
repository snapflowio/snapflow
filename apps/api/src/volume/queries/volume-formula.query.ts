/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FormulaColumns, FormulaTable } from '@mikro-orm/core';
import { MACHINE_CLONE_CHECK_NAME } from '../../machine/constants/machine-report.constants';
import { MachineDiagnosticStatus } from '../../machine/enums/machine-diagnostic-status.enum';
import type { Volume } from '../entities/volume.entity';

const FAILED_CLONE_CHECK = JSON.stringify({
	checks: [
		{ name: MACHINE_CLONE_CHECK_NAME, status: MachineDiagnosticStatus.FAILED },
	],
});

export function keepsOldDiskSql(
	_columns: FormulaColumns<Volume>,
	table: FormulaTable
): string {
	return `EXISTS (
		SELECT 1 FROM stale_volume_copy kept_copy
		WHERE kept_copy."volumeId" = ${table.alias}.id AND kept_copy.kept
	)`;
}

export function backupPausesWritesSql(
	_columns: FormulaColumns<Volume>,
	table: FormulaTable
): string {
	return `EXISTS (
		SELECT 1 FROM machine home_machine
		WHERE home_machine.id = ${table.alias}."homeMachineId"
			AND home_machine.diagnostics @> '${FAILED_CLONE_CHECK}'::jsonb
	)`;
}
