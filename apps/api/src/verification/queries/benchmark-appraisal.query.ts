/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { BENCHMARK_POLICY } from '../constants/benchmark-policy.constants';
import { BenchmarkState } from '../enums/benchmark-state.enum';

const SETTLED_BENCHMARKS_SQL = `SELECT benchmark.id AS "id"
	FROM "machine_benchmark" benchmark
	LEFT JOIN "job" job ON job.id = benchmark."jobId"
	WHERE benchmark.state = ?
		AND (job."completedAt" IS NOT NULL OR benchmark."challengeExpiresAt" <= now())
	ORDER BY benchmark."issuedAt"
	LIMIT ?`;

export async function settledBenchmarkIds(
	manager: EntityManager
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(SETTLED_BENCHMARKS_SQL, [
		BenchmarkState.PENDING,
		BENCHMARK_POLICY.APPRAISAL_BATCH_SIZE,
	]);
	return rows.map(({ id }) => id);
}
