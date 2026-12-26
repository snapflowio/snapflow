/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import type { WorkloadStateFields } from '../../types/workload-state-fields.types';
import { isUnexpectedTermination } from './workload-termination.util';

export function awaitsAutomaticRestart(
	workload: Pick<
		WorkloadStateFields,
		'state' | 'desiredState' | 'terminationReason'
	>
): boolean {
	return (
		workload.state === WorkloadState.STOPPED &&
		workload.desiredState === WorkloadDesiredState.STARTED &&
		isUnexpectedTermination(workload.terminationReason)
	);
}
