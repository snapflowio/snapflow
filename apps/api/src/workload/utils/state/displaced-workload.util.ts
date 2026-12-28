/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { sqlValueList } from '../../../infra/database/utils/sql-value-list.util';
import type { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { WorkloadStopCause } from '../../enums/workload-stop-cause.enum';

const DISPLACING_CAUSES = [
	WorkloadStopCause.HOST_TERMS,
	WorkloadStopCause.PREEMPTED,
	WorkloadStopCause.HOST_STOPPED_GPU,
	WorkloadStopCause.MACHINE_HELD,
] as const;

export function wasDisplaced({
	state,
	desiredState,
	stopRequest,
}: Pick<Workload, 'state' | 'desiredState' | 'stopRequest'>): boolean {
	return (
		state === WorkloadState.STOPPED &&
		desiredState === WorkloadDesiredState.STOPPED &&
		DISPLACING_CAUSES.some((cause) => cause === stopRequest?.cause)
	);
}

export function displacedWorkloadSql(workload: string): string {
	return `(${workload}.state = '${WorkloadState.STOPPED}'
		AND ${workload}."desiredState" = '${WorkloadDesiredState.STOPPED}'
		AND COALESCE(${workload}."stopRequest"->>'cause', '') IN (${sqlValueList(DISPLACING_CAUSES)}))`;
}
