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
import { cursorPageFields } from '../../common/dto/cursor-page.dto';
import { flag } from '../../common/dto/fields/boolean.field';
import { integer, nullableInteger } from '../../common/dto/fields/number.field';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { ResourceShape } from '../../common/values/resource-shape.value';
import { parseDatabaseTimestamp } from '../../infra/database/utils/database-time.util';
import { locationSchema, toLocationDto } from '../../location/dto/location.dto';
import { gpuTypeSchema } from '../../machine/enums/gpu-type.enum';
import type { MachineBenchmark } from '../../verification/entities/machine-benchmark.entity';
import { benchmarkStateSchema } from '../../verification/enums/benchmark-state.enum';
import { MARKUP_BASIS_POINTS_DESCRIPTION } from '../constants/marketplace.constants';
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
		category: machineCategorySchema,
		location: locationSchema.nullable(),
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
		markupBasisPoints: integer(MARKUP_BASIS_POINTS_DESCRIPTION),
		gpuOnly: flag('Rented only to GPU sandboxes'),
		available: z.boolean(),
		unavailableReason: machineUnavailableReasonSchema.nullable(),
		priceCardId: z.uuid().nullable().meta({
			description:
				'Null for machines of the requesting organization, which are unpriced',
		}),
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
		category: row.category,
		location: toLocationDto(row),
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
		hourlyPriceMicroUsd: offer.hourly.grossMicroUsd.toString(),
		stoppedHourlyPriceMicroUsd: offer.stopped.grossMicroUsd.toString(),
		wholeMachineHourlyPriceMicroUsd:
			offer.wholeMachineHourly.grossMicroUsd.toString(),
		markupBasisPoints: offer.markupBasisPoints,
		gpuOnly: row.gpu_only,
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
		suiteVersion: z.int(),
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
						suiteVersion: benchmark.suiteVersion,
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
		measuredAt: z.iso.datetime(),
		latestBenchmark: machineBenchmarkSummarySchema.nullable(),
		benchmarkHistory: z.array(machinePassedBenchmarkSchema).meta({
			description: 'Most recent passed benchmarks, newest first',
		}),
		hostHourlyMicroUsd: z
			.string()
			.meta({ description: 'Host share of the hourly price' }),
		markupHourlyMicroUsd: z
			.string()
			.meta({ description: 'Platform fee share of the hourly price' }),
		hostWholeMachineHourlyMicroUsd: z.string().meta({
			description: 'Host share of the whole-machine hourly price',
		}),
	})
);

export type MachineDetailDto = z.input<typeof machineDetailSchema>;

export function toMachineDetailDto(
	machine: BrowseMachine,
	latestBenchmark: MachineBenchmark | null,
	passedBenchmarks: readonly MachineBenchmark[]
): MachineDetailDto {
	const { row, offer } = machine;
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
		measuredAt: parseDatabaseTimestamp(row.measured_at).toISOString(),
		latestBenchmark: latestBenchmark && {
			state: latestBenchmark.state,
			issuedAt: latestBenchmark.issuedAt.toISOString(),
			completedAt: toIsoStringOrNull(latestBenchmark.completedAt),
		},
		benchmarkHistory: toMachinePassedBenchmarks(passedBenchmarks),
		hostHourlyMicroUsd: offer.hourly.hostMicroUsd.toString(),
		markupHourlyMicroUsd: offer.hourly.markupMicroUsd.toString(),
		hostWholeMachineHourlyMicroUsd:
			offer.wholeMachineHourly.hostMicroUsd.toString(),
	};
}
