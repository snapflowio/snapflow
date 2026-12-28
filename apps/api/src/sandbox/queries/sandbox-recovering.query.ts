/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FormulaColumns, FormulaTable } from '@mikro-orm/core';
import { WorkloadRuntimeState } from '../../workload/enums/workload-runtime-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import type { Sandbox } from '../entities/sandbox.entity';

export function sandboxRecoveringSql(
	_columns: FormulaColumns<Sandbox>,
	table: FormulaTable
): string {
	return `EXISTS (
		SELECT 1
		FROM workload recovering_workload
		WHERE recovering_workload.id = ${table.alias}."workloadId"
			AND recovering_workload.state = '${WorkloadState.ERROR}'
			AND recovering_workload."runtimeDirectives"->'recovery' IS NOT NULL
			AND NOT EXISTS (
				SELECT 1
				FROM workload_observed_status recovering_status
				WHERE recovering_status."workloadId" = recovering_workload.id
					AND recovering_status."observedSpecGeneration" = recovering_workload."specGeneration"
					AND recovering_status.state <> '${WorkloadRuntimeState.CREATING}'
			)
	)`;
}
