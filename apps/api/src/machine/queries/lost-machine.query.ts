/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { MACHINE_HEALTH_STALE_THRESHOLD_MS } from '../constants/machine.constants';
import { MachineState } from '../enums/machine-state.enum';

function secondsAgoSql(seconds: number): string {
	return `(transaction_timestamp() - make_interval(secs => ${seconds}))`;
}

export function lastHealthySql(machine: string): string {
	return `COALESCE(${machine}."lastHealthyAt", ${machine}."createdAt")`;
}

export function lostMachineSql(machine: string, graceMinutes: number): string {
	const graceStart = secondsAgoSql(graceMinutes * SECONDS_PER_MINUTE);
	return `(${machine}.state <> '${MachineState.READY}' AND ${lastHealthySql(machine)} < ${graceStart}
		AND EXISTS (
			SELECT 1 FROM machine witness
			WHERE witness.id <> ${machine}.id AND witness.state = '${MachineState.READY}'
				AND witness."lastHealthyAt" >= ${secondsAgoSql(MACHINE_HEALTH_STALE_THRESHOLD_MS / MILLISECONDS_PER_SECOND)}
				AND COALESCE((
					SELECT max(gap."endAt") FROM machine_health_gap gap
					WHERE gap."machineId" = witness.id
				), witness."createdAt") <= ${graceStart}
		))`;
}
