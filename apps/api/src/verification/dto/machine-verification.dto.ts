/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { flag } from '../../common/dto/fields/boolean.field';
import { integer } from '../../common/dto/fields/number.field';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { machineTierSchema } from '../../marketplace/enums/machine-tier.enum';
import { BENCHMARK_DEFERRAL_GUIDANCE } from '../constants/benchmark-guidance.constants';
import type { MachineBenchmark } from '../entities/machine-benchmark.entity';
import { benchmarkBlockerSchema } from '../enums/benchmark-blocker.enum';
import {
	type BenchmarkDeferralReason,
	benchmarkDeferralReasonSchema,
} from '../enums/benchmark-deferral-reason.enum';
import { benchmarkFailureCodeSchema } from '../enums/benchmark-failure-code.enum';
import {
	BenchmarkState,
	benchmarkStateSchema,
} from '../enums/benchmark-state.enum';
import { benchmarkTriggerSchema } from '../enums/benchmark-trigger.enum';
import type { BenchmarkBlock } from '../utils/benchmark/benchmark-block.util';
import {
	benchmarkFailureCode,
	benchmarkFailureGuidance,
} from '../utils/benchmark/benchmark-guidance.util';

const HOST_FIX_DESCRIPTION = 'What the host can do about it';

const benchmarkFailureDetailSchema = contract(
	'BenchmarkFailureDetail',
	z.object({
		code: benchmarkFailureCodeSchema,
		summary: z.string().meta({ description: 'What the benchmark found' }),
		fix: z.string().meta({ description: HOST_FIX_DESCRIPTION }),
	})
);

type BenchmarkFailureDetailDto = z.input<typeof benchmarkFailureDetailSchema>;

function toBenchmarkFailureDetailDto(code: string): BenchmarkFailureDetailDto {
	return {
		code: benchmarkFailureCode(code),
		...benchmarkFailureGuidance(code),
	};
}

const benchmarkDeferralSchema = contract(
	'BenchmarkDeferral',
	z.object({
		reason: benchmarkDeferralReasonSchema,
		summary: z.string().meta({ description: 'Why the benchmark was deferred' }),
		fix: z.string().meta({ description: HOST_FIX_DESCRIPTION }),
	})
);

type BenchmarkDeferralDto = z.input<typeof benchmarkDeferralSchema>;

function toBenchmarkDeferralDto(
	reason: BenchmarkDeferralReason
): BenchmarkDeferralDto {
	return { reason, ...BENCHMARK_DEFERRAL_GUIDANCE[reason] };
}

export const machineBenchmarkSchema = contract(
	'MachineBenchmark',
	z.object({
		id: z.uuid(),
		trigger: benchmarkTriggerSchema,
		state: benchmarkStateSchema,
		attempt: integer('Consecutive automatic attempts, counting this one'),
		issuedAt: z.iso.datetime(),
		challengeExpiresAt: z.iso.datetime().meta({
			description: 'When the machine must have finished the benchmark',
		}),
		completedAt: nullableTimestamp,
		deferral: benchmarkDeferralSchema.nullable(),
		nextAttemptAt: nullableTimestamp.meta({
			description: 'When Snapflow retries a deferred benchmark',
		}),
		failures: z.array(benchmarkFailureDetailSchema),
		expiresAt: nullableTimestamp.meta({
			description:
				'When a passed benchmark expires; Snapflow renews it while the machine is idle before then',
		}),
	})
);

export type MachineBenchmarkDto = z.input<typeof machineBenchmarkSchema>;

export function toMachineBenchmarkDto(
	benchmark: MachineBenchmark
): MachineBenchmarkDto {
	return {
		id: benchmark.id,
		trigger: benchmark.trigger,
		state: benchmark.state,
		attempt: benchmark.attempt,
		issuedAt: benchmark.issuedAt.toISOString(),
		challengeExpiresAt: benchmark.challengeExpiresAt.toISOString(),
		completedAt: toIsoStringOrNull(benchmark.completedAt),
		deferral: benchmark.deferralReason
			? toBenchmarkDeferralDto(benchmark.deferralReason)
			: null,
		nextAttemptAt: toIsoStringOrNull(benchmark.nextAttemptAt),
		failures:
			benchmark.state === BenchmarkState.FAILED
				? benchmark.failureReasons.map(toBenchmarkFailureDetailDto)
				: [],
		expiresAt: toIsoStringOrNull(benchmark.validUntil),
	};
}

const benchmarkRequestAvailabilitySchema = contract(
	'BenchmarkRequestAvailability',
	z.object({
		available: flag('A benchmark can be requested now'),
		blocker: benchmarkBlockerSchema.nullable(),
		message: z.string().nullable(),
	})
);

type BenchmarkRequestAvailabilityDto = z.input<
	typeof benchmarkRequestAvailabilitySchema
>;

export function toBenchmarkRequestAvailabilityDto(
	block: BenchmarkBlock | null
): BenchmarkRequestAvailabilityDto {
	return {
		available: block === null,
		blocker: block?.blocker ?? null,
		message: block?.message ?? null,
	};
}

const machineVerificationChecklistSchema = contract(
	'MachineVerificationChecklist',
	z.object({
		payoutWallet: flag(
			'A verified payout wallet that is not sanctioned is linked'
		),
		benchmark: flag(
			'An unexpired benchmark passed for the current hardware inventory'
		),
		fingerprintUnique: z.boolean(),
		hardwareIdentified: flag(
			'The passing benchmark reported at least one hardware identifier, such as a board, disk or GPU serial'
		),
		networkMinimum: z.boolean(),
		diskMinimum: z.boolean(),
		listedDays: z.int(),
		uptimeBasisPoints: z.int(),
		spotChecksPassed30d: z.int(),
	})
);

export const machineVerificationSchema = contract(
	'MachineVerification',
	z.object({
		tier: machineTierSchema,
		reasons: z.array(z.string()),
		checklist: machineVerificationChecklistSchema,
		latestBenchmark: machineBenchmarkSchema.nullable(),
		benchmarkExpiresAt: nullableTimestamp.meta({
			description:
				'When the passed benchmark the machine is listed on expires; the machine is treated as not benchmarked afterwards',
		}),
		benchmarkRequest: benchmarkRequestAvailabilitySchema,
	})
);

export type MachineVerificationDto = z.input<typeof machineVerificationSchema>;
