/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Workload } from '../../workload/entities/workload.entity';
import type { WorkloadPlacement } from '../../workload/entities/workload-placement.entity';
import { UsageMode } from '../constants/usage-lifecycle.constants';
import type { WorkloadUsagePeriod } from '../entities/workload-usage-period.entity';

interface UsagePeriodTarget {
	workload: Pick<Workload, 'machineId' | 'cpu' | 'mem' | 'gpu' | 'disk'>;
	placement: Pick<
		WorkloadPlacement,
		'id' | 'machineId' | 'assignmentGeneration'
	>;
	mode: UsageMode;
}

export function usagePeriodMatches(
	period: WorkloadUsagePeriod,
	{ workload, placement, mode }: UsagePeriodTarget
): boolean {
	const computeMatches =
		mode === UsageMode.FULL
			? period.cpu === workload.cpu &&
				period.mem === workload.mem &&
				period.gpu === workload.gpu
			: period.cpu === 0 && period.mem === 0 && period.gpu === 0;
	return (
		period.mode === mode &&
		placement.machineId === workload.machineId &&
		period.machineId === workload.machineId &&
		period.placementId === placement.id &&
		period.assignmentGeneration === placement.assignmentGeneration &&
		period.disk === workload.disk &&
		computeMatches
	);
}
