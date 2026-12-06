/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { StoredJobPayload } from '../../../machine-job/types/stored-job-payload.types';
import type { MachineBenchmark } from '../../entities/machine-benchmark.entity';
import { BenchmarkProfile } from '../../enums/benchmark-profile.enum';

type ChallengedBenchmark = Pick<
	MachineBenchmark,
	| 'id'
	| 'nonce'
	| 'suiteVersion'
	| 'cpu'
	| 'memoryGib'
	| 'diskGib'
	| 'gpu'
	| 'issuedAt'
	| 'challengeExpiresAt'
>;

export function registrationChallenge(
	benchmark: ChallengedBenchmark,
	speedtestUrl: string,
	speedtestToken: string
): StoredJobPayload {
	return {
		benchmarkMachine: {
			benchmarkId: benchmark.id,
			nonce: benchmark.nonce,
			suiteVersion: benchmark.suiteVersion,
			profile: BenchmarkProfile.REGISTRATION,
			shape: {
				cpu: benchmark.cpu,
				memoryGib: benchmark.memoryGib,
				diskGib: benchmark.diskGib,
				gpu: benchmark.gpu,
			},
			speedtestUrl,
			speedtestToken,
			issuedAt: benchmark.issuedAt.toISOString(),
			expiresAt: benchmark.challengeExpiresAt.toISOString(),
		},
	};
}
