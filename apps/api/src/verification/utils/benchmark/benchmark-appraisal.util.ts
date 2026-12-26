/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { millisecondsBetween } from '../../../common/utils/time.util';
import type {
	BenchmarkMachineResult,
	BenchmarkMeasurements,
	HostInventory,
} from '../../../machine/dto/contract/benchmark-result.dto';
import { withinMachineClock } from '../../../machine/utils/machine-clock.util';
import type {
	MachineInventory,
	MachineMeasurements,
} from '../../../marketplace/types/machine.types';
import {
	BENCHMARK_FAILURE,
	type BenchmarkFailure,
} from '../../enums/benchmark-failure-code.enum';
import { FingerprintKind } from '../../enums/fingerprint-kind.enum';
import type {
	BenchmarkImageTrust,
	BenchmarkParameters,
	EdgeIdentityKey,
	MeasuredCompute,
} from '../../types/benchmark.types';
import {
	type FingerprintDigest,
	verifiedFingerprints,
} from '../inventory-digest.util';
import { parseBenchmarkNonce } from '../nonce-stream.util';
import { appraiseCompute } from '../proof/measurement-appraisal.util';
import {
	type SpeedtestResult,
	verifySpeedtests,
} from '../speedtest/speedtest-receipt.util';
import { imageReferenceDigest } from './benchmark-image.util';
import { verifySignedResult } from './benchmark-signature.util';

interface AppraisedBenchmark {
	id: string;
	nonce: string;
	memoryGib: number;
	diskGib: number;
	cpu: number;
	gpu: number;
	issuedAt: Date;
}

interface AppraisedJob {
	acceptedSessionId: string | null;
	startedAt: Date | null;
	completedAt: Date | null;
}

interface AppraisedMachine {
	identityKeyId: string | null;
	identityPublicKey: string | null;
}

export interface BenchmarkAppraisalInput {
	benchmark: AppraisedBenchmark;
	job: AppraisedJob;
	machine: AppraisedMachine;
	machineInventoryDigest: string | null;
	speedtestTokens: readonly string[];
	result: BenchmarkMachineResult;
	trustedBenchmarkImage: BenchmarkImageTrust;
	edgeKeys: ReadonlyMap<string, EdgeIdentityKey>;
	parameters: BenchmarkParameters;
}

export type BenchmarkAppraisal =
	| {
			passed: true;
			measurements: MachineMeasurements;
			inventory: MachineInventory;
			fingerprints: FingerprintDigest[];
	  }
	| { passed: false; failures: BenchmarkFailure[] };

function rejected(...failures: BenchmarkFailure[]): BenchmarkAppraisal {
	return { passed: false, failures };
}

function bindingFailure(
	input: BenchmarkAppraisalInput,
	result: BenchmarkMachineResult,
	completedAt: Date
): BenchmarkFailure | null {
	const { benchmark, job, machine } = input;
	if (result.benchmarkId !== benchmark.id) {
		return BENCHMARK_FAILURE.WRONG_BENCHMARK;
	}
	if (!job.acceptedSessionId) return BENCHMARK_FAILURE.WRONG_SESSION;
	if (
		!machine.identityKeyId ||
		!machine.identityPublicKey ||
		result.machineKeyId !== machine.identityKeyId
	) {
		return BENCHMARK_FAILURE.WRONG_KEY;
	}
	if (!verifySignedResult(result, machine.identityPublicKey)) {
		return BENCHMARK_FAILURE.SIGNATURE_INVALID;
	}
	if (
		!withinMachineClock(
			new Date(result.signedAt),
			benchmark.issuedAt,
			completedAt
		)
	) {
		return BENCHMARK_FAILURE.SIGNED_OUTSIDE_WINDOW;
	}
	return null;
}

interface VerifiedResult {
	nonce: Uint8Array;
	result: BenchmarkMachineResult;
	measurements: BenchmarkMeasurements;
	inventory: HostInventory;
	fingerprints: FingerprintDigest[];
	completedAt: Date;
}

interface PassedEvidence {
	compute: MeasuredCompute;
	speedtest: SpeedtestResult;
}

function serverObservedMillis(job: AppraisedJob): number {
	return job.startedAt && job.completedAt
		? millisecondsBetween(job.startedAt, job.completedAt)
		: 0;
}

function imageFailure(
	input: BenchmarkAppraisalInput,
	result: BenchmarkMachineResult
): BenchmarkFailure | null {
	const trust = input.trustedBenchmarkImage;
	if (trust.state === 'unresolved') {
		return BENCHMARK_FAILURE.BENCHMARK_RELEASE_UNRESOLVED;
	}
	return trust.state === 'trusted' &&
		imageReferenceDigest(result.benchmarkImage) === trust.digest
		? null
		: BENCHMARK_FAILURE.BENCHMARK_IMAGE_UNTRUSTED;
}

function verifyResult(
	input: BenchmarkAppraisalInput
): VerifiedResult | { failure: BenchmarkFailure } {
	const nonce = parseBenchmarkNonce(input.benchmark.nonce);
	const { result } = input;
	const { measurements, hostInventory: inventory } = result;
	const completedAt = input.job.completedAt;
	if (!nonce || !completedAt) {
		return { failure: BENCHMARK_FAILURE.MALFORMED_RESULT };
	}
	const failure =
		bindingFailure(input, result, completedAt) ?? imageFailure(input, result);
	if (failure) return { failure };
	const fingerprints = verifiedFingerprints(inventory);
	if (!fingerprints) return { failure: BENCHMARK_FAILURE.INVENTORY_INVALID };
	return { nonce, result, measurements, inventory, fingerprints, completedAt };
}

function workFailures(
	input: BenchmarkAppraisalInput,
	verified: VerifiedResult
): BenchmarkFailure[] {
	const failures: BenchmarkFailure[] = [];
	if (verified.inventory.inventoryDigest !== input.machineInventoryDigest) {
		failures.push(BENCHMARK_FAILURE.INVENTORY_CHANGED);
	}
	const workMillis = verified.measurements.cpu?.workMillis ?? 0;
	const observedMillis = serverObservedMillis(input.job);
	if (
		observedMillis < input.parameters.minimumServerObservedMillis ||
		observedMillis < workMillis
	) {
		failures.push(BENCHMARK_FAILURE.WORK_TOO_SHORT);
	}
	return failures;
}

function passedAppraisal(
	benchmark: AppraisedBenchmark,
	verified: VerifiedResult,
	evidence: PassedEvidence
): BenchmarkAppraisal {
	const { compute, speedtest } = evidence;
	const { disk, gpu } = compute;
	return {
		passed: true,
		inventory: {
			inventoryDigest: verified.inventory.inventoryDigest,
			cpuModel: verified.inventory.cpuModel,
		},
		fingerprints: verified.fingerprints,
		measurements: {
			benchmarkId: benchmark.id,
			vcpu: compute.vcpu,
			memoryGib: benchmark.memoryGib,
			cpuSingleThreadScore: compute.cpuSingleThreadScore,
			cpuScorePerVcpu: compute.cpuScorePerVcpu,
			memoryBandwidthMibps: compute.memoryBandwidthMibps,
			memoryLatencyNs: compute.memoryLatencyNs,
			diskRandomReadIops: disk.randomReadIops,
			diskSequentialMibps: disk.sequentialReadMibps,
			diskSequentialWriteMibps: disk.sequentialWriteMibps,
			diskReadLatencyMicros: disk.readLatencyP99Micros,
			diskFsyncLatencyMicros: disk.fsyncLatencyP99Micros,
			networkDownlinkMbps: speedtest.downlinkMbps,
			networkUplinkMbps: speedtest.uplinkMbps,
			networkMinRttMs: speedtest.minRttMs,
			networkLoadedRttMs: speedtest.loadedRttMs,
			networkJitterMs: speedtest.jitterMs,
			gpuType: gpu?.gpuType ?? null,
			gpuCount: gpu?.gpuCount ?? 0,
			gpuMemoryGib: gpu?.gpuMemoryGib ?? 0,
			gpuTflops: gpu?.gpuTflops ?? 0,
			gpuUsableMemoryMib: gpu?.gpuUsableMemoryMib ?? 0,
			gpuCopyMibps: gpu?.gpuCopyMibps ?? 0,
			measuredAt: verified.completedAt,
		},
	};
}

export function appraiseBenchmarkResult(
	input: BenchmarkAppraisalInput
): BenchmarkAppraisal {
	const verified = verifyResult(input);
	if ('failure' in verified) return rejected(verified.failure);
	const { benchmark } = input;
	const { measurements } = verified;
	const gpuFingerprints = new Set(
		verified.fingerprints
			.filter(({ kind }) => kind === FingerprintKind.GPU_UUID)
			.map(({ valueDigest }) => valueDigest)
	);
	const compute = appraiseCompute(
		verified.nonce,
		{
			cpu: benchmark.cpu,
			memoryGib: benchmark.memoryGib,
			diskGib: benchmark.diskGib,
			gpu: benchmark.gpu,
		},
		measurements,
		input.parameters,
		gpuFingerprints
	);
	const speedtests = verifySpeedtests(
		measurements.speedtests,
		{
			tokens: input.speedtestTokens,
			notBefore: benchmark.issuedAt,
			notAfter: verified.completedAt,
			minimumDirectionBytes: input.parameters.minimumSpeedtestBytes,
		},
		input.edgeKeys
	);
	const failures = [
		...workFailures(input, verified),
		...compute.failures,
		...(speedtests.verified ? [] : [speedtests.failure]),
	];
	if (failures.length > 0 || !compute.compute || !speedtests.verified) {
		return rejected(...new Set(failures));
	}
	return passedAppraisal(benchmark, verified, {
		compute: compute.compute,
		speedtest: speedtests.result,
	});
}
