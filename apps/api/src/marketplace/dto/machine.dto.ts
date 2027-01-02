/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { gpuTypeSchema } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import * as z from 'zod';
import { cursorPageFields } from '../../common/dto/cursor-page.dto';
import { flag } from '../../common/dto/fields/boolean.field';
import { nullableInteger } from '../../common/dto/fields/number.field';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { ResourceShape } from '../../common/values/resource-shape.value';
import { parseDatabaseTimestamp } from '../../infra/database/utils/database-time.util';
import {
	publicLocationSchema,
	toPublicLocationDto,
} from '../../location/dto/location.dto';
import { gpuConnectionSchema } from '../../machine/enums/gpu-connection.enum';
import type { MachineBenchmark } from '../../verification/entities/machine-benchmark.entity';
import { benchmarkStateSchema } from '../../verification/enums/benchmark-state.enum';
import { machineCategorySchema } from '../enums/machine-category.enum';
import { machineTierSchema } from '../enums/machine-tier.enum';
import { machineUnavailableReasonSchema } from '../enums/machine-unavailable-reason.enum';
import type {
	BrowseMachine,
	BrowsePage,
} from '../utils/listings/machine-browse.util';
import { resourceShapeSchema } from './resource-shape.dto';

const machineListingSchema = contract(
	'MachineListing',
	z.object({
		machineId: z.uuid(),
		name: z.string(),
		hostName: z.string(),
		tier: machineTierSchema,
		hostVerified: z.boolean().meta({
			description:
				'Verified badge: staff verified the host and the machine passes its spot checks',
		}),
		category: machineCategorySchema,
		location: publicLocationSchema.nullable(),
		cpuModel: z.string().nullable(),
		vcpu: z.int(),
		memoryGiB: z.int(),
		diskGiB: z.int(),
		gpuType: gpuTypeSchema.nullable(),
		gpuCount: z.int(),
		gpuMemoryGiB: z.int(),
		cpuScorePerVcpu: nullableInteger,
		diskRandomReadIops: nullableInteger,
		networkDownlinkMbps: nullableInteger,
		reliabilityBasisPoints: z.int(),
		uptimeBasisPoints: z.int(),
		hourlyPriceMicroUsd: z
			.string()
			.meta({ description: 'All-in hourly price for the requested shape' }),
		stoppedHourlyPriceMicroUsd: z
			.string()
			.meta({ description: 'All-in hourly price while stopped (disk only)' }),
		wholeMachineHourlyPriceMicroUsd: z.string().meta({
			description:
				'All-in hourly price of the whole machine with the requested disk, rented only while nothing else runs on it',
		}),
		gpuOnly: flag(
			'Takes GPU work, and other work only from customers who already run something on it'
		),
		interruptibleOnly: flag(
			'The GPU draws the screen of its host, so it takes only interruptible work; the prices shown are interruptible prices'
		),
		gpuConnection: gpuConnectionSchema.nullable(),
		containerIsolation: z.boolean().nullable().meta({
			description:
				'Whether the machine runs workloads as containers isolated by gVisor, which is weaker than a virtual machine; null while the machine has not reported how it isolates them',
		}),
		available: z.boolean(),
		unavailableReason: machineUnavailableReasonSchema.nullable(),
		priceCardId: z.uuid(),
	})
);

type MachineListingDto = z.input<typeof machineListingSchema>;

function toMachineListingDto(machine: BrowseMachine): MachineListingDto {
	const { row, offer } = machine;
	return {
		machineId: row.machine_id,
		name: row.name,
		hostName: row.host_name,
		tier: row.tier,
		hostVerified: row.host_verified,
		category: row.category,
		location: toPublicLocationDto(row),
		cpuModel: row.cpu_model,
		vcpu: row.vcpu,
		memoryGiB: row.memory_gib,
		diskGiB: row.disk_gib,
		gpuType: row.gpu_type,
		gpuCount: row.gpu_count,
		gpuMemoryGiB: row.gpu_memory_gib,
		cpuScorePerVcpu: row.cpu_score_per_vcpu,
		diskRandomReadIops: row.disk_random_read_iops,
		networkDownlinkMbps: row.network_downlink_mbps,
		reliabilityBasisPoints: row.reliability_basis_points,
		uptimeBasisPoints: row.uptime_basis_points,
		hourlyPriceMicroUsd: offer.hourly.priceMicroUsd.toString(),
		stoppedHourlyPriceMicroUsd: offer.stopped.priceMicroUsd.toString(),
		wholeMachineHourlyPriceMicroUsd:
			offer.wholeMachineHourly.priceMicroUsd.toString(),
		gpuOnly: row.gpu_only,
		interruptibleOnly: row.interruptible_only,
		gpuConnection: row.gpu_connection,
		containerIsolation: row.container_isolation,
		available: machine.unavailableReason === null,
		unavailableReason: machine.unavailableReason,
		priceCardId: offer.priceCardId,
	};
}

export const listingPageSchema = contract(
	'ListingPage',
	cursorPageFields(machineListingSchema).extend({ total: z.int() })
);

export type ListingPageDto = z.input<typeof listingPageSchema>;

export function toListingPageDto(page: BrowsePage): ListingPageDto {
	return {
		items: page.items.map(toMachineListingDto),
		nextCursor: page.nextCursor,
		total: page.total,
	};
}

const machineBenchmarkSummarySchema = contract(
	'MachineBenchmarkSummary',
	z.object({
		state: benchmarkStateSchema,
		issuedAt: z.iso.datetime(),
		completedAt: nullableTimestamp,
	})
);

const machinePassedBenchmarkSchema = contract(
	'MachinePassedBenchmark',
	z.object({
		completedAt: z.iso.datetime(),
		shape: resourceShapeSchema.meta({
			description: 'Inventory the benchmark measured and verified',
		}),
	})
);

type MachinePassedBenchmarkDto = z.input<typeof machinePassedBenchmarkSchema>;

function toMachinePassedBenchmarks(
	benchmarks: readonly MachineBenchmark[]
): MachinePassedBenchmarkDto[] {
	return benchmarks.flatMap((benchmark) =>
		benchmark.completedAt
			? [
					{
						completedAt: benchmark.completedAt.toISOString(),
						shape: { ...ResourceShape.fromColumns(benchmark) },
					},
				]
			: []
	);
}

export const machineDetailSchema = contract(
	'MachineDetail',
	machineListingSchema.extend({
		cpuSingleThreadScore: nullableInteger,
		memoryBandwidthMibps: nullableInteger,
		memoryLatencyNs: nullableInteger,
		diskSequentialMibps: nullableInteger.meta({
			description: 'Sequential read throughput',
		}),
		diskSequentialWriteMibps: nullableInteger,
		diskReadLatencyMicros: nullableInteger.meta({
			description: 'p99 random read latency',
		}),
		diskFsyncLatencyMicros: nullableInteger.meta({
			description: 'p99 fsync latency',
		}),
		networkUplinkMbps: nullableInteger,
		networkMinRttMs: z.number().nullable().meta({
			description: 'Lowest round-trip time to the edge',
		}),
		networkLoadedRttMs: z.number().nullable().meta({
			description: 'Median smoothed round-trip time under load',
		}),
		networkJitterMs: z.number().nullable().meta({
			description: 'Median round-trip time variance under load',
		}),
		gpuTflops: z.int(),
		gpuUsableMemoryMiB: z.int().meta({
			description:
				'Memory of each GPU that a workload could write and read back at the last benchmark',
		}),
		gpuCopyMibps: z.int().meta({
			description:
				'Speed of a real copy between the memory of the machine and the GPU, in the slower direction',
		}),
		measuredAt: z.iso.datetime(),
		latestBenchmark: machineBenchmarkSummarySchema.nullable(),
		benchmarkHistory: z.array(machinePassedBenchmarkSchema).meta({
			description: 'Most recent passed benchmarks, newest first',
		}),
	})
);

export type MachineDetailDto = z.input<typeof machineDetailSchema>;

export function toMachineDetailDto(
	machine: BrowseMachine,
	latestBenchmark: MachineBenchmark | null,
	passedBenchmarks: readonly MachineBenchmark[]
): MachineDetailDto {
	const { row } = machine;
	return {
		...toMachineListingDto(machine),
		cpuSingleThreadScore: row.cpu_single_thread_score,
		memoryBandwidthMibps: row.memory_bandwidth_mibps,
		memoryLatencyNs: row.memory_latency_ns,
		diskSequentialMibps: row.disk_sequential_mibps,
		diskSequentialWriteMibps: row.disk_sequential_write_mibps,
		diskReadLatencyMicros: row.disk_read_latency_micros,
		diskFsyncLatencyMicros: row.disk_fsync_latency_micros,
		networkUplinkMbps: row.network_uplink_mbps,
		networkMinRttMs: row.network_min_rtt_ms,
		networkLoadedRttMs: row.network_loaded_rtt_ms,
		networkJitterMs: row.network_jitter_ms,
		gpuTflops: row.gpu_tflops,
		gpuUsableMemoryMiB: row.gpu_usable_memory_mib,
		gpuCopyMibps: row.gpu_copy_mibps,
		measuredAt: parseDatabaseTimestamp(row.measured_at).toISOString(),
		latestBenchmark: latestBenchmark && {
			state: latestBenchmark.state,
			issuedAt: latestBenchmark.issuedAt.toISOString(),
			completedAt: toIsoStringOrNull(latestBenchmark.completedAt),
		},
		benchmarkHistory: toMachinePassedBenchmarks(passedBenchmarks),
	};
}
