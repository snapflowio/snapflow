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
import {
	type GpuCard,
	identifyGpuCard,
} from '@snapflow/schemas/gpu/utils/gpu-catalog.util';
import { BASIS_POINTS_SCALE } from '../../../common/constants/money.constants';
import type {
	BenchmarkMeasurements,
	CpuMeasurement,
	GpuMeasurement,
	MemoryMeasurement,
} from '../../../machine/dto/contract/benchmark-result.dto';
import {
	BENCHMARK_PROTOCOL,
	GPU_SPEED_LIMIT_PERCENT,
	MINIMUM_GPU_COPY_MIBPS,
	MINIMUM_VERIFIED_GPU_MEMORY_PERCENT,
} from '../../constants/benchmark-policy.constants';
import {
	BENCHMARK_FAILURE,
	type BenchmarkFailure,
} from '../../enums/benchmark-failure-code.enum';
import type {
	BenchmarkParameters,
	BenchmarkShapeValues,
	MeasuredCompute,
	MeasuredGpu,
} from '../../types/benchmark.types';
import { hexDigest } from '../inventory-digest.util';
import { verifyCpuProof } from './benchmark-verification.util';
import { verifyGemmProof } from './gemm-proof.util';

const PERCENT = 100;

interface ComputeAppraisal {
	failures: BenchmarkFailure[];
	compute: MeasuredCompute | null;
}

interface Capacity {
	gib: number;
	guestAllowanceBytes: number;
}

function capacityMet(
	bytes: number,
	capacity: Capacity,
	parameters: BenchmarkParameters
): boolean {
	return (
		BigInt(bytes) * BigInt(BASIS_POINTS_SCALE) >=
		(BigInt(capacity.gib) * BigInt(BYTES_PER_GIB) -
			BigInt(capacity.guestAllowanceBytes)) *
			BigInt(parameters.minimumCapacityBasisPoints)
	);
}

function cpuScorePerVcpu(cpu: CpuMeasurement | undefined): number {
	return cpu && cpu.threads > 0
		? Math.floor(cpu.multiThreadScore / cpu.threads)
		: 0;
}

function appraiseCpu(
	nonce: Uint8Array,
	shape: BenchmarkShapeValues,
	cpu: CpuMeasurement | undefined,
	parameters: BenchmarkParameters
): BenchmarkFailure[] {
	const failures: BenchmarkFailure[] = [];
	if (!cpu || !verifyCpuProof(nonce, cpu, parameters)) {
		failures.push(BENCHMARK_FAILURE.CPU_PROOF_INVALID);
	}
	if (cpu && cpu.threads !== shape.cpu) {
		failures.push(BENCHMARK_FAILURE.CPU_THREADS_MISMATCH);
	}
	if (cpu && cpu.workMillis < parameters.minimumCpuWorkMillis) {
		failures.push(BENCHMARK_FAILURE.WORK_TOO_SHORT);
	}
	if (cpuScorePerVcpu(cpu) < parameters.minimumCpuScorePerVcpu) {
		failures.push(BENCHMARK_FAILURE.CPU_SCORE_LOW);
	}
	return failures;
}

function appraiseMemory(
	shape: BenchmarkShapeValues,
	memory: MemoryMeasurement | undefined,
	parameters: BenchmarkParameters
): BenchmarkFailure[] {
	const failures: BenchmarkFailure[] = [];
	const capacity = {
		gib: shape.memoryGib,
		guestAllowanceBytes: parameters.guestMemoryAllowanceBytes,
	};
	if (!capacityMet(memory?.bytes ?? 0, capacity, parameters)) {
		failures.push(BENCHMARK_FAILURE.MEMORY_CAPACITY_LOW);
	}
	if (
		memory &&
		memory.pageTouchP999Micros > parameters.maximumPageTouchP999Micros
	) {
		failures.push(BENCHMARK_FAILURE.MEMORY_OVERCOMMITTED);
	}
	return failures;
}

function verifiedMostMemory(card: GpuCard, verifiedBytes: number): boolean {
	const cardBytes = card.memoryGib * BYTES_PER_GIB;
	return (
		verifiedBytes <= cardBytes &&
		verifiedBytes * PERCENT >= cardBytes * MINIMUM_VERIFIED_GPU_MEMORY_PERCENT
	);
}

function speedInRange(card: GpuCard, tflops: number): boolean {
	const percent = (tflops / card.matrixTflops) * PERCENT;
	return (
		percent >= GPU_SPEED_LIMIT_PERCENT.MINIMUM &&
		percent <= GPU_SPEED_LIMIT_PERCENT.MAXIMUM
	);
}

function appraiseGpu(
	nonce: Uint8Array,
	index: number,
	gpu: GpuMeasurement,
	card: GpuCard,
	parameters: BenchmarkParameters,
	gpuFingerprints: ReadonlySet<string> | null
): BenchmarkFailure[] {
	const failures: BenchmarkFailure[] = [];
	if (gpuFingerprints && !gpuFingerprints.has(hexDigest(gpu.uuid))) {
		failures.push(BENCHMARK_FAILURE.GPU_NOT_IN_INVENTORY);
	}
	if (!verifiedMostMemory(card, gpu.vramBytes)) {
		failures.push(BENCHMARK_FAILURE.VRAM_CAPACITY_LOW);
	}
	if (
		!verifyGemmProof(
			nonce,
			index,
			gpu,
			BENCHMARK_PROTOCOL.GEMM_ABSOLUTE_TOLERANCE,
			parameters
		)
	) {
		failures.push(BENCHMARK_FAILURE.GEMM_PROOF_INVALID);
	}
	if (!speedInRange(card, gpu.tflops)) {
		failures.push(BENCHMARK_FAILURE.GPU_TFLOPS_OUT_OF_BAND);
	}
	if (gpu.copyMibps < MINIMUM_GPU_COPY_MIBPS) {
		failures.push(BENCHMARK_FAILURE.GPU_LINK_SLOW);
	}
	if (gpu.memoryErrors > 0 || gpu.retiredPagesPending) {
		failures.push(BENCHMARK_FAILURE.GPU_MEMORY_ERRORS);
	}
	if (gpu.memoryLeftovers > 0) {
		failures.push(BENCHMARK_FAILURE.GPU_MEMORY_LEFTOVERS);
	}
	return failures;
}

function appraiseGpus(
	nonce: Uint8Array,
	gpus: readonly GpuMeasurement[],
	expectedCount: number,
	parameters: BenchmarkParameters,
	gpuFingerprints: ReadonlySet<string> | null
): { failures: BenchmarkFailure[]; gpu: MeasuredGpu | null } {
	if (gpus.length !== expectedCount) {
		return { failures: [BENCHMARK_FAILURE.GPU_COUNT_MISMATCH], gpu: null };
	}
	if (gpus.length === 0) return { failures: [], gpu: null };
	const cards = gpus.flatMap(
		(gpu) =>
			identifyGpuCard(gpu.pciDeviceId, gpu.memoryGib * BYTES_PER_GIB) ?? []
	);
	if (cards.length !== gpus.length) {
		return { failures: [BENCHMARK_FAILURE.GPU_UNRECOGNIZED], gpu: null };
	}
	const [first] = cards;
	if (cards.some((card) => card.type !== first.type)) {
		return { failures: [BENCHMARK_FAILURE.GPU_MIXED_MODELS], gpu: null };
	}
	const failures = gpus.flatMap((gpu, index) =>
		appraiseGpu(nonce, index, gpu, cards[index], parameters, gpuFingerprints)
	);
	return {
		failures,
		gpu: {
			gpuType: first.type,
			gpuCount: gpus.length,
			gpuMemoryGib: first.memoryGib,
			gpuTflops: Math.min(...gpus.map((gpu) => gpu.tflops)),
			gpuUsableMemoryMib: Math.floor(
				Math.min(...gpus.map((gpu) => gpu.vramBytes)) / BYTES_PER_MIB
			),
			gpuCopyMibps: Math.min(...gpus.map((gpu) => gpu.copyMibps)),
		},
	};
}

export function appraiseCompute(
	nonce: Uint8Array,
	shape: BenchmarkShapeValues,
	measurements: BenchmarkMeasurements,
	parameters: BenchmarkParameters,
	gpuFingerprints: ReadonlySet<string> | null
): ComputeAppraisal {
	const { cpu, memory, disk } = measurements;
	const gpus = appraiseGpus(
		nonce,
		measurements.gpus,
		shape.gpu,
		parameters,
		gpuFingerprints
	);
	const failures = [
		...appraiseCpu(nonce, shape, cpu, parameters),
		...appraiseMemory(shape, memory, parameters),
		...(disk ? [] : [BENCHMARK_FAILURE.DISK_MISSING]),
		...gpus.failures,
	];
	if (failures.length > 0 || !cpu || !memory || !disk) {
		return { failures, compute: null };
	}
	return {
		failures,
		compute: {
			vcpu: cpu.threads,
			cpuSingleThreadScore: cpu.singleThreadScore,
			cpuScorePerVcpu: cpuScorePerVcpu(cpu),
			memoryBandwidthMibps: memory.bandwidthMibps,
			memoryLatencyNs: memory.latencyNs,
			disk,
			gpu: gpus.gpu,
		},
	};
}
