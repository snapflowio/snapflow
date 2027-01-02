/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FormulaColumns, FormulaTable } from '@mikro-orm/core';
import type { Machine } from '../../machine/entities/machine.entity';
import { placedMachineRuntimeSql } from '../../machine/queries/placed-machine-runtime.query';
import type { Workload } from '../entities/workload.entity';
import { WorkloadRuntimeState } from '../enums/workload-runtime-state.enum';

type WorkloadFormula = (
	columns: FormulaColumns<Workload>,
	table: FormulaTable
) => string;

export const paymentHoldLimitSql: WorkloadFormula = (_columns, table) =>
	`(CASE WHEN ${table.alias}."pausedForPayment" THEN (
		SELECT hold_channel."voucherError"
		FROM payment_channel_charge hold_charge
		JOIN payment_channel hold_channel ON hold_channel.id = hold_charge."paymentChannelId"
		WHERE hold_charge."workloadId" = ${table.alias}.id
		ORDER BY hold_charge."createdAt" DESC
		LIMIT 1
	) END)`;

export function placedMachineLocationSql(
	column: keyof Pick<Machine, 'country' | 'continent' | 'region'>
): WorkloadFormula {
	return (_columns, table) => `(
		SELECT located_machine."${column}"
		FROM workload_placement location_placement
		JOIN machine located_machine ON located_machine.id = location_placement."machineId"
		WHERE location_placement."workloadId" = ${table.alias}.id
		ORDER BY location_placement."placedAt" DESC
		LIMIT 1
	)`;
}

export const machineRuntimeSql: WorkloadFormula = (_columns, table) =>
	placedMachineRuntimeSql(`${table.alias}."machineId"`);

export const workloadReadySql: WorkloadFormula = (_columns, table) =>
	`EXISTS (
		SELECT 1 FROM workload_observed_status ready_status
		WHERE ready_status."workloadId" = ${table.alias}.id
			AND ready_status.state = '${WorkloadRuntimeState.STARTED}'
			AND ready_status."workloadReadyAt" IS NOT NULL
	)`;
