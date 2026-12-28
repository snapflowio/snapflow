/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Machine } from '../../machine/entities/machine.entity';
import type { MachineRevocation } from '../../machine/entities/machine-revocation.entity';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { isEvacuating } from '../../machine/utils/machine-revocation.util';
import type { Workload } from '../entities/workload.entity';
import { WorkloadDesiredState } from '../enums/workload-desired-state.enum';
import { WorkloadStopCause } from '../enums/workload-stop-cause.enum';
import { relocationEnded } from './relocation-deadline.util';

export interface LeavingTerms {
	automaticStay: boolean;
	retireAutomatic: boolean;
	recoverableOnly: boolean;
	stopCause: WorkloadStopCause | null;
}

export function leavingTerms(
	machine: Pick<Machine, 'state' | 'withdrawnAt'>,
	revocation: MachineRevocation | null
): LeavingTerms {
	const stopCause = revocation ? WorkloadStopCause.MACHINE_HELD : null;
	if (revocation && isEvacuating(revocation)) {
		return {
			automaticStay: revocation.escalatedAt === null,
			retireAutomatic: false,
			recoverableOnly: false,
			stopCause,
		};
	}
	const ended = relocationEnded(machine);
	return {
		automaticStay: !ended,
		retireAutomatic: ended,
		recoverableOnly: machine.state === MachineState.REVOKED,
		stopCause,
	};
}

export function stopCauseFor(
	{ stopCause }: LeavingTerms,
	{ desiredState }: Pick<Workload, 'desiredState'>
): WorkloadStopCause | null {
	return desiredState === WorkloadDesiredState.STARTED ? stopCause : null;
}
