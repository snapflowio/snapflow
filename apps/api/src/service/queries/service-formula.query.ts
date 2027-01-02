/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FormulaColumns, FormulaTable } from '@mikro-orm/core';
import { ServiceRuntimeState } from '@snapflow/schemas/service/enums/service-runtime-state.enum';
import { placedMachineRuntimeSql } from '../../machine/queries/placed-machine-runtime.query';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import type { Service } from '../entities/service.entity';

type ReplicaColumn = 'machineId' | 'errorReason';

function currentReplicaSql(table: FormulaTable, column: ReplicaColumn): string {
	return `(
		SELECT replica."${column}"
		FROM workload replica
		WHERE replica."ownerKind" = '${WorkloadOwnerKind.SERVICE}'
			AND replica."ownerId" = ${table.alias}.id::text
			AND replica."desiredState" <> '${WorkloadDesiredState.DESTROYED}'
			AND replica."machineId" IS NOT NULL
		ORDER BY (replica.state = '${WorkloadState.STARTED}') DESC,
			replica."createdAt" DESC
		LIMIT 1
	)`;
}

export const runningMachineSql = (
	_columns: FormulaColumns<Service>,
	table: FormulaTable
): string => currentReplicaSql(table, 'machineId');

export const machineRuntimeSql = (
	_columns: FormulaColumns<Service>,
	table: FormulaTable
): string => placedMachineRuntimeSql(currentReplicaSql(table, 'machineId'));

export const stateReasonSql = (
	_columns: FormulaColumns<Service>,
	table: FormulaTable
): string => `COALESCE(
	CASE WHEN ${table.alias}."runtimeState" = '${ServiceRuntimeState.UNREACHABLE}' THEN (
		SELECT reachability.failure
		FROM service_reachability reachability
		WHERE reachability."serviceId" = ${table.alias}.id
	) END,
	${currentReplicaSql(table, 'errorReason')}
)`;
