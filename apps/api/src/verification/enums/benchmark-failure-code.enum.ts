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

export const BENCHMARK_FAILURE = {
	JOB_FAILED: 'job_failed',
	MALFORMED_RESULT: 'malformed_result',
	WRONG_BENCHMARK: 'wrong_benchmark',
	BENCHMARK_IMAGE_UNTRUSTED: 'benchmark_image_untrusted',
	BENCHMARK_RELEASE_UNRESOLVED: 'benchmark_release_unresolved',
	WRONG_SESSION: 'wrong_session',
	WRONG_KEY: 'wrong_machine_key',
	SIGNATURE_INVALID: 'signature_invalid',
	SIGNED_OUTSIDE_WINDOW: 'signed_outside_window',
	INVENTORY_INVALID: 'inventory_invalid',
	INVENTORY_CHANGED: 'inventory_changed',
	WORK_TOO_SHORT: 'work_too_short',
	CPU_PROOF_INVALID: 'cpu_proof_invalid',
	CPU_THREADS_MISMATCH: 'cpu_threads_mismatch',
	CPU_SCORE_LOW: 'cpu_score_low',
	MEMORY_CAPACITY_LOW: 'memory_capacity_low',
	MEMORY_OVERCOMMITTED: 'memory_overcommitted',
	DISK_MISSING: 'disk_missing',
	SPEEDTEST_INVALID: 'speedtest_invalid',
	SPEEDTEST_MISSING: 'speedtest_missing',
	GPU_COUNT_MISMATCH: 'gpu_count_mismatch',
	GPU_UNRECOGNIZED: 'gpu_unrecognized',
	GPU_MIXED_MODELS: 'gpu_mixed_models',
	GPU_NOT_IN_INVENTORY: 'gpu_not_in_inventory',
	VRAM_CAPACITY_LOW: 'vram_capacity_low',
	GEMM_PROOF_INVALID: 'gemm_proof_invalid',
	GPU_TFLOPS_OUT_OF_BAND: 'gpu_tflops_out_of_band',
	GPU_LINK_SLOW: 'gpu_link_slow',
	GPU_MEMORY_ERRORS: 'gpu_memory_errors',
	GPU_MEMORY_LEFTOVERS: 'gpu_memory_leftovers',
} as const;

export type BenchmarkFailure =
	(typeof BENCHMARK_FAILURE)[keyof typeof BENCHMARK_FAILURE];

export const benchmarkFailureCodeSchema = contract(
	'BenchmarkFailureCode',
	z.enum(BENCHMARK_FAILURE)
);
