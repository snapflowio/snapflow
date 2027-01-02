/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import {
	addMinutes,
	millisecondsBetween,
} from '../../../common/utils/time.util';
import { BENCHMARK_BLOCKER_MESSAGE } from '../../constants/benchmark-guidance.constants';
import { BENCHMARK_POLICY } from '../../constants/benchmark-policy.constants';
import { BenchmarkBlocker } from '../../enums/benchmark-blocker.enum';

export interface BenchmarkBlock {
	blocker: BenchmarkBlocker;
	message: string;
}

export function benchmarkBlock(blocker: BenchmarkBlocker): BenchmarkBlock {
	return { blocker, message: BENCHMARK_BLOCKER_MESSAGE[blocker] };
}

export function benchmarkCooldownStart(now: Date): Date {
	return addMinutes(now, -BENCHMARK_POLICY.HOST_REQUEST_COOLDOWN_MINUTES);
}

export function benchmarkCooldownBlock(
	completedAt: Date,
	now: Date
): BenchmarkBlock {
	const remaining = Math.ceil(
		millisecondsBetween(benchmarkCooldownStart(now), completedAt) /
			MILLISECONDS_PER_MINUTE
	);
	return {
		blocker: BenchmarkBlocker.BENCHMARK_PENDING,
		message: `A benchmark just finished. You can run another in ${remaining} min`,
	};
}
