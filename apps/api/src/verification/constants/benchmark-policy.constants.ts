/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BYTES_PER_GIB,
	BYTES_PER_MIB,
} from '@snapflow/schemas/common/constants/byte.constants';
import { JobErrorCode } from '../../machine-job/enums/job-error-code.enum';
import { BenchmarkBlocker } from '../enums/benchmark-blocker.enum';
import { BenchmarkDeferralReason } from '../enums/benchmark-deferral-reason.enum';
import {
	BENCHMARK_FAILURE,
	type BenchmarkFailure,
} from '../enums/benchmark-failure-code.enum';
import { BenchmarkTrigger } from '../enums/benchmark-trigger.enum';
import type { BenchmarkParameters } from '../types/benchmark.types';

const SPEEDTEST_TOKEN_BUDGET_GIB = 128;

export const GUEST_RELEASE = {
	REPOSITORY: 'snapflowio/snapflow/platform',
	ARTIFACT_ANNOTATION: 'io.snapflow.platform.artifact',
	BENCHMARK_ARTIFACT: 'benchmark',
	BENCHMARK_ARTIFACT_TYPE: 'application/vnd.snapflow.guest.benchmark.v1',
	INDEX_MEDIA_TYPE: 'application/vnd.oci.image.index.v1+json',
	IMAGE_MEDIA_TYPE: 'application/vnd.oci.image.manifest.v1+json',
	DIGEST_PREFIX: 'sha256:',
	PLATFORM_SEPARATOR: '/',
	REFERENCE_DIGEST_SEPARATOR: '@',
	REQUEST_TIMEOUT_MILLISECONDS: 5_000,
	MAXIMUM_INDEX_BYTES: 4 * BYTES_PER_MIB,
} as const;

export const BENCHMARK_PROTOCOL = {
	DOMAIN: 'snapflow-machine-benchmark',
	NONCE_BYTES: 32,
	DIGEST_BYTES: 32,
	CHACHA20_IV_BYTES: 16,
	CHACHA20_BLOCK_INDEX_OFFSET: 8,
	CPU_SEGMENT_ITERATIONS: 65_536,
	CPU_SAMPLE_COUNT: 48,
	GEMM_SAMPLE_COUNT: 8,
	GEMM_DIMENSION: 4_096,
	GEMM_ELEMENT_MASK: 0x07,
	GEMM_ELEMENT_OFFSET: 4,
	GEMM_ELEMENT_BYTES: 4,
	GEMM_ABSOLUTE_TOLERANCE: 0.5,
	SPEEDTEST_RECEIPT_DOMAIN: 'snapflow.speedtest-receipt',
} as const;

export const BENCHMARK_LABEL = {
	CPU: 'cpu',
	CPU_SEED: 'cpu-seed',
	GEMM: 'gemm',
	GEMM_A: 'gemm-a',
	GEMM_B: 'gemm-b',
	STREAM: 'stream',
	SAMPLE: 'sample',
} as const;

export const BENCHMARK_POLICY = {
	GUEST_DISK_GIB: 8,
	CHALLENGE_TTL_MINUTES: 60,
	HOST_REQUEST_COOLDOWN_MINUTES: 10,
	MINIMUM_CAPACITY_BASIS_POINTS: 9_500,
	GUEST_MEMORY_ALLOWANCE_BYTES: 512 * BYTES_PER_MIB,
	MINIMUM_CPU_WORK_MILLISECONDS: 15_000,
	MINIMUM_SERVER_OBSERVED_MILLISECONDS: 60_000,
	MINIMUM_CPU_SCORE_PER_VCPU: 250,
	MAXIMUM_PAGE_TOUCH_P999_MICROSECONDS: 100,
	MINIMUM_SPEEDTEST_BYTES: 64 * BYTES_PER_MIB,
	BITS_PER_BYTE: 8,
	BITS_PER_MEGABIT_PER_MILLISECOND: 1_000,
	APPRAISAL_BATCH_SIZE: 10,
	ISSUE_BATCH_SIZE: 50,
} as const;

export const GPU_SPEED_LIMIT_PERCENT = {
	MINIMUM: 80,
	MAXIMUM: 130,
} as const;

export const MINIMUM_GPU_COPY_MIBPS = 2_861;

export const MINIMUM_VERIFIED_GPU_MEMORY_PERCENT = 75;

export const BENCHMARK_RETRY = {
	BASE_DELAY_MINUTES: 5,
	BACKOFF_FACTOR: 3,
	MAXIMUM_DELAY_MINUTES: 360,
	JITTER_RATIO: 0.2,
} as const;

export const BENCHMARK_VALIDITY = {
	TTL_DAYS: 30,
	RENEWAL_LEAD_DAYS: 7,
} as const;

export const AUTOMATIC_BENCHMARK_TRIGGERS: ReadonlySet<BenchmarkTrigger> =
	new Set([
		BenchmarkTrigger.REGISTRATION,
		BenchmarkTrigger.INVENTORY_CHANGE,
		BenchmarkTrigger.RELEASE_CHANGE,
		BenchmarkTrigger.RETRY,
		BenchmarkTrigger.RENEWAL,
	]);

export const HOST_PRESENT_BENCHMARK_TRIGGERS: ReadonlySet<BenchmarkTrigger> =
	new Set([BenchmarkTrigger.REGISTRATION, BenchmarkTrigger.HOST_REQUEST]);

export const BENCHMARK_BLOCKER_DEFERRAL: Readonly<
	Partial<Record<BenchmarkBlocker, BenchmarkDeferralReason>>
> = {
	[BenchmarkBlocker.MACHINE_BUSY]: BenchmarkDeferralReason.MACHINE_BUSY,
	[BenchmarkBlocker.DISK_UNAVAILABLE]:
		BenchmarkDeferralReason.INSUFFICIENT_CAPACITY,
	[BenchmarkBlocker.GPU_UNAVAILABLE]: BenchmarkDeferralReason.GPU_UNAVAILABLE,
	[BenchmarkBlocker.SPEEDTEST_UNAVAILABLE]:
		BenchmarkDeferralReason.SPEEDTEST_UNAVAILABLE,
};

export const BENCHMARK_JOB_ERROR_DEFERRAL: Readonly<
	Partial<Record<JobErrorCode, BenchmarkDeferralReason>>
> = {
	[JobErrorCode.MACHINE_BUSY]: BenchmarkDeferralReason.MACHINE_BUSY,
	[JobErrorCode.INSUFFICIENT_CAPACITY]:
		BenchmarkDeferralReason.INSUFFICIENT_CAPACITY,
	[JobErrorCode.DEADLINE_EXCEEDED]: BenchmarkDeferralReason.DEADLINE_EXCEEDED,
};

export const BENCHMARK_PARAMETERS: Readonly<BenchmarkParameters> = {
	cpuSegmentIterations: BENCHMARK_PROTOCOL.CPU_SEGMENT_ITERATIONS,
	cpuSampleCount: BENCHMARK_PROTOCOL.CPU_SAMPLE_COUNT,
	gemmDimension: BENCHMARK_PROTOCOL.GEMM_DIMENSION,
	gemmSampleCount: BENCHMARK_PROTOCOL.GEMM_SAMPLE_COUNT,
	minimumCapacityBasisPoints: BENCHMARK_POLICY.MINIMUM_CAPACITY_BASIS_POINTS,
	guestMemoryAllowanceBytes: BENCHMARK_POLICY.GUEST_MEMORY_ALLOWANCE_BYTES,
	minimumCpuWorkMillis: BENCHMARK_POLICY.MINIMUM_CPU_WORK_MILLISECONDS,
	minimumServerObservedMillis:
		BENCHMARK_POLICY.MINIMUM_SERVER_OBSERVED_MILLISECONDS,
	minimumCpuScorePerVcpu: BENCHMARK_POLICY.MINIMUM_CPU_SCORE_PER_VCPU,
	maximumPageTouchP999Micros:
		BENCHMARK_POLICY.MAXIMUM_PAGE_TOUCH_P999_MICROSECONDS,
	minimumSpeedtestBytes: BENCHMARK_POLICY.MINIMUM_SPEEDTEST_BYTES,
};

export const SPEEDTEST_TOKEN = {
	SIGNATURE_DOMAIN: 'snapflow.speedtest-token',
	KEY_DERIVATION_DOMAIN: 'speedtest-token-signing',
	KEY_DERIVATION_SUBJECT: 'ed25519-seed',
	BYTE_BUDGET: BigInt(SPEEDTEST_TOKEN_BUDGET_GIB) * BigInt(BYTES_PER_GIB),
	KEY_SEPARATOR: '.',
	UINT64_BYTES: 8,
	ED25519_SEED_BYTES: 32,
	ED25519_PKCS8_PREFIX: '302e020100300506032b657004220420',
} as const;

export const SPEEDTEST_ENDPOINT = {
	PROTOCOL: 'https:',
	PATH: '/_snapflow/speedtest',
} as const;

export const BENCHMARK_JOB = {
	APPRAISE: 'appraise-machine-benchmarks',
	ISSUE: 'issue-machine-benchmarks',
} as const;

export const BENCHMARK_INTEGRITY_FAILURES: ReadonlySet<string> =
	new Set<BenchmarkFailure>([
		BENCHMARK_FAILURE.SIGNATURE_INVALID,
		BENCHMARK_FAILURE.BENCHMARK_IMAGE_UNTRUSTED,
		BENCHMARK_FAILURE.INVENTORY_INVALID,
		BENCHMARK_FAILURE.CPU_PROOF_INVALID,
		BENCHMARK_FAILURE.GEMM_PROOF_INVALID,
		BENCHMARK_FAILURE.SPEEDTEST_INVALID,
		BENCHMARK_FAILURE.GPU_NOT_IN_INVENTORY,
	]);

export const BENCHMARK_FAILURE_DEFERRAL: Readonly<
	Partial<Record<BenchmarkFailure, BenchmarkDeferralReason>>
> = {
	[BENCHMARK_FAILURE.SPEEDTEST_MISSING]:
		BenchmarkDeferralReason.SPEEDTEST_UNAVAILABLE,
	[BENCHMARK_FAILURE.BENCHMARK_RELEASE_UNRESOLVED]:
		BenchmarkDeferralReason.RETRYABLE_FAILURE,
};
