/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { offsetDateTime } from '@snapflow/schemas/common/fields/date-time.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nonnegativeInteger } from '../../../common/dto/fields/number.field';
import { sha256Hex } from '../../../usage/schemas/machine-usage-envelope.schema';
import { fingerprintKindSchema } from '../../../verification/enums/fingerprint-kind.enum';
import { speedtestDirectionSchema } from '../../../verification/enums/speedtest-direction.enum';
import { MACHINE_CONTRACT_LIMITS } from '../../constants/machine-contract.constants';
import { bytes, uint64 } from '../fields/machine-contract.field';

export const fingerprintComponentSchema = contract(
	'FingerprintComponent',
	z.strictObject({ kind: fingerprintKindSchema, valueDigest: sha256Hex })
);

export const hostInventorySchema = contract(
	'HostInventory',
	z.strictObject({
		components: z.array(fingerprintComponentSchema),
		inventoryDigest: sha256Hex,
		cpuModel: z.string(),
	})
);

export type HostInventory = z.output<typeof hostInventorySchema>;

export const merkleSampleSchema = contract(
	'MerkleSample',
	z.strictObject({ index: uint64, leaf: bytes, path: z.array(bytes) })
);

export type MerkleSample = z.output<typeof merkleSampleSchema>;

export const cpuMeasurementSchema = contract(
	'CpuMeasurement',
	z.strictObject({
		threads: nonnegativeInteger,
		iterationsPerThread: uint64,
		root: bytes,
		samples: z.array(merkleSampleSchema),
		workMillis: uint64,
		singleThreadScore: nonnegativeInteger,
		multiThreadScore: nonnegativeInteger,
	})
);

export type CpuMeasurement = z.output<typeof cpuMeasurementSchema>;

export const memoryMeasurementSchema = contract(
	'MemoryMeasurement',
	z.strictObject({
		bytes: uint64,
		bandwidthMibps: nonnegativeInteger,
		latencyNs: nonnegativeInteger,
		pageTouchP999Micros: nonnegativeInteger,
	})
);

export type MemoryMeasurement = z.output<typeof memoryMeasurementSchema>;

export const diskMeasurementSchema = contract(
	'DiskMeasurement',
	z.strictObject({
		randomReadIops: nonnegativeInteger,
		sequentialReadMibps: nonnegativeInteger,
		sequentialWriteMibps: nonnegativeInteger,
		readLatencyP99Micros: nonnegativeInteger,
		fsyncLatencyP99Micros: nonnegativeInteger,
	})
);

export type DiskMeasurement = z.output<typeof diskMeasurementSchema>;

export const speedtestReceiptSchema = contract(
	'SpeedtestReceipt',
	z.strictObject({
		direction: speedtestDirectionSchema,
		bytes: uint64,
		startedAt: offsetDateTime,
		finishedAt: offsetDateTime,
		measuredBytes: uint64,
		measuredStartedAt: offsetDateTime,
		minRttMicros: nonnegativeInteger,
		smoothedRttMicros: nonnegativeInteger,
		rttVarianceMicros: nonnegativeInteger,
		retransmittedSegments: uint64,
		sentSegments: uint64,
		edgeKeyId: z.string().nonempty(),
		signature: bytes,
	})
);

export type SpeedtestReceipt = z.output<typeof speedtestReceiptSchema>;

export const gpuMeasurementSchema = contract(
	'GpuMeasurement',
	z.strictObject({
		pciDeviceId: z.string(),
		uuid: z.string(),
		memoryGib: nonnegativeInteger,
		vramBytes: uint64,
		gemmRoot: bytes,
		gemmSamples: z.array(merkleSampleSchema),
		tflops: nonnegativeInteger,
		pcieCurrentSpeedMts: nonnegativeInteger,
		pcieMaxSpeedMts: nonnegativeInteger,
		pcieCurrentWidth: nonnegativeInteger,
		pcieMaxWidth: nonnegativeInteger,
		uncorrectedEccErrors: uint64,
		retiredPagesPending: z.boolean(),
	})
);

export type GpuMeasurement = z.output<typeof gpuMeasurementSchema>;

export const benchmarkMeasurementsSchema = contract(
	'BenchmarkMeasurements',
	z.strictObject({
		cpu: cpuMeasurementSchema.optional(),
		memory: memoryMeasurementSchema.optional(),
		disk: diskMeasurementSchema.optional(),
		speedtests: z
			.array(speedtestReceiptSchema)
			.max(MACHINE_CONTRACT_LIMITS.maximumSpeedtestReceipts),
		gpus: z.array(gpuMeasurementSchema),
	})
);

export type BenchmarkMeasurements = z.output<
	typeof benchmarkMeasurementsSchema
>;

export const benchmarkMachineResultSchema = contract(
	'BenchmarkMachineResult',
	z.strictObject({
		benchmarkId: z.uuid(),
		measurements: benchmarkMeasurementsSchema,
		hostInventory: hostInventorySchema,
		machineKeyId: z.string().nonempty(),
		signedAt: offsetDateTime,
		signature: bytes,
		benchmarkImage: z.string(),
	})
);

export type BenchmarkMachineResult = z.output<
	typeof benchmarkMachineResultSchema
>;
