/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GpuType } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import { SHARED_VCPUS_PER_GUARANTEED_VCPU } from '@snapflow/schemas/marketplace/constants/pricing.constants';
import { BASIS_POINTS_SCALE } from '../../common/constants/money.constants';
import { containsPattern } from '../../common/utils/pagination/like-pattern.util';
import type { ResourceShapeFields } from '../../common/values/resource-shape.value';
import type { Continent } from '../../location/enums/continent.enum';
import type {
	GeoPoint,
	LocationConstraint,
} from '../../location/types/geo-location.types';
import {
	constrainedContinents,
	constrainedCountries,
	countryCodesNamed,
} from '../../location/utils/location-constraint.util';
import { CpuClass } from '../../machine/enums/cpu-class.enum';
import type { GpuConnection } from '../../machine/enums/gpu-connection.enum';
import { MachineRuntimeFeature } from '../../machine/enums/machine-runtime-feature.enum';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { reportedContainerIsolationSql } from '../../machine/utils/machine-tenancy.util';
import { cpuWorkGate } from '../../placement/queries/cpu-work-gate.query';
import { conjunction } from '../../placement/queries/machine-candidate-gates.query';
import { MINIMUM_VALUE_PRICE_MICRO_USD } from '../constants/marketplace.constants';
import { HOURS_PER_BILLING_MONTH } from '../constants/pricing.constants';
import { MachineBrowseSort } from '../enums/machine-browse-sort.enum';
import type { MachineCategory } from '../enums/machine-category.enum';
import type { MachineTier } from '../enums/machine-tier.enum';
import { RENTER_LISTING_SQL } from '../utils/listings/listing-offer.util';
import { currentAssessmentSql } from './machine-assessment.query';
import {
	countedCompute,
	hostGateSql,
	workloadGateSql,
} from './machine-eligibility.query';
import {
	OFFER_CARD_COLUMNS_SQL,
	type OfferCardRow,
} from './offer-card-columns.query';
import { verifiedHostMachineCondition } from './verified-host.query';

export interface MachineBrowseRow extends OfferCardRow {
	machine_id: string;
	name: string;
	country: string | null;
	continent: Continent | null;
	region: string | null;
	latitude: number | null;
	longitude: number | null;
	host_name: string;
	organization_id: string;
	tier: MachineTier;
	category: MachineCategory;
	cpu_model: string | null;
	vcpu: number;
	memory_gib: number;
	disk_gib: number;
	gpu_type: GpuType | null;
	gpu_count: number;
	gpu_memory_gib: number;
	gpu_tflops: number;
	gpu_usable_memory_mib: number;
	gpu_copy_mibps: number;
	cpu_single_thread_score: number | null;
	cpu_score_per_vcpu: number | null;
	memory_bandwidth_mibps: number | null;
	memory_latency_ns: number | null;
	disk_random_read_iops: number | null;
	disk_sequential_mibps: number | null;
	disk_sequential_write_mibps: number | null;
	disk_read_latency_micros: number | null;
	disk_fsync_latency_micros: number | null;
	network_downlink_mbps: number | null;
	network_uplink_mbps: number | null;
	network_min_rtt_ms: number | null;
	network_loaded_rtt_ms: number | null;
	network_jitter_ms: number | null;
	measured_at: Date | string;
	listed_since: Date | string | null;
	created_at: Date | string;
	reliability_basis_points: number;
	uptime_basis_points: number;
	paused: boolean;
	online: boolean;
	qualified: boolean;
	fits: boolean;
	gpu_only: boolean;
	interruptible_only: boolean;
	gpu_connection: GpuConnection | null;
	host_verified: boolean;
	container_isolation: boolean | null;
}

export interface BrowseDemand {
	shape: ResourceShapeFields;
	cpuClass: CpuClass;
	interruptible?: boolean;
}

export interface MachineBrowseFilter extends BrowseDemand {
	customerOrganizationId: string;
	category?: MachineCategory;
	gpuTypes?: readonly GpuType[];
	gpuConnection?: GpuConnection;
	locations?: readonly LocationConstraint[];
	tiers?: readonly MachineTier[];
	minimumReliabilityBasisPoints?: number;
	persistentVolumes?: boolean;
	containerIsolation?: boolean;
	minimumGpuMemoryGiB?: number;
	search?: string;
	machineId?: string;
	order?: MachineBrowseOrder;
	limit: number;
}

export interface MachineBrowseOrder {
	sort: MachineBrowseSort;
	origin: GeoPoint | null;
}

export interface MachineBrowseQuery {
	sql: string;
	bindings: unknown[];
}

export interface Condition {
	sql: string;
	bindings: unknown[];
}

const RELIABILITY_SQL = 'COALESCE(assessment."reliabilityBasisPoints", 0)';

const READABLE_GPU_TYPE_SQL = `replace(machine."gpuType", '_', ' ')`;

const READABLE_CONTINENT_SQL = `replace(machine.continent::text, '_', ' ')`;

const INTERRUPTIBLE_ONLY_SQL =
	'(machine."gpuOffered" AND machine."usableGpuCount" > 0 AND machine."onDemandGpuCount" = 0)';

const GPU_CONNECTION_SQL = `(CASE WHEN machine."gpuCount" > 0 THEN machine."gpuCards"->0->>'connection' END)`;

const CONTAINER_ISOLATION_SQL = reportedContainerIsolationSql('machine');

const UNORDERED: Condition = { sql: '', bindings: [] };

export function publicListingCondition(): Condition {
	return {
		sql: `(${RENTER_LISTING_SQL.sql} AND card.id IS NOT NULL)`,
		bindings: [...RENTER_LISTING_SQL.bindings],
	};
}

export function rentableListingCondition(
	customerOrganizationId: string
): Condition {
	const publicListing = publicListingCondition();
	return {
		sql: `(${publicListing.sql} AND machine."organizationId" <> ?)`,
		bindings: [...publicListing.bindings, customerOrganizationId],
	};
}

export const HOST_DISPLAY_NAME_SQL =
	'COALESCE(host_profile."displayName", organization.name)';

function locationCondition(
	constraints: readonly LocationConstraint[]
): Condition {
	const countries = constrainedCountries(constraints);
	const continents = constrainedContinents(constraints);
	return {
		sql: '(machine.country = ANY(ARRAY[?]::varchar[]) OR machine.continent::text = ANY(ARRAY[?]::varchar[]))',
		bindings: [countries, continents],
	};
}

function searchCondition(search: string): Condition {
	const pattern = containsPattern(search);
	return {
		sql: `(machine.name ILIKE ? OR ${HOST_DISPLAY_NAME_SQL} ILIKE ?
			OR machine."cpuModel" ILIKE ? OR ${READABLE_GPU_TYPE_SQL} ILIKE ?
			OR machine.region ILIKE ? OR ${READABLE_CONTINENT_SQL} ILIKE ?
			OR machine.country = ANY(ARRAY[?]::varchar[]))`,
		bindings: [
			pattern,
			pattern,
			pattern,
			pattern,
			pattern,
			pattern,
			countryCodesNamed(search),
		],
	};
}

function runtimeConditions({
	persistentVolumes,
	containerIsolation,
}: MachineBrowseFilter): Condition[] {
	const conditions: Condition[] = [];
	if (persistentVolumes === true) {
		conditions.push({
			sql: `jsonb_exists(machine."runtimeCapabilities"->'features', ?)`,
			bindings: [MachineRuntimeFeature.VOLUME],
		});
	}
	if (containerIsolation !== undefined) {
		conditions.push({
			sql: `${CONTAINER_ISOLATION_SQL} = ?`,
			bindings: [containerIsolation],
		});
	}
	return conditions;
}

function optionalConditions(filter: MachineBrowseFilter): Condition[] {
	const conditions: Condition[] = [];
	if (filter.search !== undefined) {
		conditions.push(searchCondition(filter.search));
	}
	if (filter.minimumGpuMemoryGiB !== undefined) {
		conditions.push({
			sql: 'machine."gpuMemoryGib" >= ?',
			bindings: [filter.minimumGpuMemoryGiB],
		});
	}
	if (filter.category !== undefined) {
		conditions.push({
			sql: 'machine.category = ?',
			bindings: [filter.category],
		});
	}
	if (filter.gpuTypes !== undefined && filter.gpuTypes.length > 0) {
		conditions.push({
			sql: 'machine."gpuType" = ANY(ARRAY[?]::varchar[])',
			bindings: [filter.gpuTypes],
		});
	}
	if (filter.gpuConnection !== undefined) {
		conditions.push({
			sql: `${GPU_CONNECTION_SQL} = ?`,
			bindings: [filter.gpuConnection],
		});
	}
	if (filter.interruptible) {
		conditions.push({ sql: 'listing."interruptibleEnabled"', bindings: [] });
	} else if (filter.interruptible === false && filter.shape.gpu > 0) {
		conditions.push({ sql: `NOT ${INTERRUPTIBLE_ONLY_SQL}`, bindings: [] });
	}
	if (filter.locations !== undefined && filter.locations.length > 0) {
		conditions.push(locationCondition(filter.locations));
	}
	if (filter.tiers !== undefined) {
		conditions.push({
			sql: 'machine.tier = ANY(ARRAY[?]::varchar[])',
			bindings: [filter.tiers],
		});
	}
	if (filter.minimumReliabilityBasisPoints !== undefined) {
		conditions.push({
			sql: `${RELIABILITY_SQL} >= ?`,
			bindings: [filter.minimumReliabilityBasisPoints],
		});
	}
	conditions.push(...runtimeConditions(filter));
	if (filter.machineId !== undefined) {
		conditions.push({
			sql: 'machine.id = ?',
			bindings: [filter.machineId],
		});
	}
	return conditions;
}

function performanceSql(shape: ResourceShapeFields): string {
	return shape.gpu > 0
		? 'machine."gpuTflops"'
		: 'COALESCE(machine."cpuScorePerVcpu", 0)';
}

function pricedInterruptibleSql({
	interruptible,
	shape,
}: Pick<MachineBrowseFilter, 'interruptible' | 'shape'>): string {
	return interruptible === undefined && shape.gpu > 0
		? INTERRUPTIBLE_ONLY_SQL
		: String(interruptible ?? false);
}

function hourlyPriceSql(filter: MachineBrowseFilter): Condition {
	return {
		sql: `((card."vcpuHourMicroUsd" * ? + card."memoryGibHourMicroUsd" * ? + card."gpuHourMicroUsd" * ?) * ?
				* (CASE WHEN ${pricedInterruptibleSql(filter)} THEN card."interruptibleBasisPoints"::numeric / ${BASIS_POINTS_SCALE} ELSE 1 END)
				+ card."diskGibMonthMicroUsd" * ?)`,
		bindings: [
			filter.cpuClass === CpuClass.SHARED
				? filter.shape.cpu / SHARED_VCPUS_PER_GUARANTEED_VCPU
				: filter.shape.cpu,
			filter.shape.memoryGiB,
			filter.shape.gpu,
			Number(HOURS_PER_BILLING_MONTH),
			filter.shape.diskGiB,
		],
	};
}

function distanceSql(origin: GeoPoint): Condition {
	return {
		sql: `asin(sqrt(power(sin(radians(machine.latitude - ?) / 2), 2)
			+ cos(radians(?)) * cos(radians(machine.latitude))
			* power(sin(radians(machine.longitude - ?) / 2), 2)))`,
		bindings: [origin.latitude, origin.latitude, origin.longitude],
	};
}

function candidateOrder(
	filter: MachineBrowseFilter,
	{ sort, origin }: MachineBrowseOrder
): Condition {
	switch (sort) {
		case MachineBrowseSort.VALUE: {
			const price = hourlyPriceSql(filter);
			return {
				sql: `(${performanceSql(filter.shape)} * ${RELIABILITY_SQL})::numeric / GREATEST(${price.sql}, ?) DESC NULLS LAST,`,
				bindings: [...price.bindings, Number(MINIMUM_VALUE_PRICE_MICRO_USD)],
			};
		}
		case MachineBrowseSort.PRICE: {
			const price = hourlyPriceSql(filter);
			return { sql: `${price.sql} ASC NULLS LAST,`, bindings: price.bindings };
		}
		case MachineBrowseSort.RELIABILITY:
			return { sql: `${RELIABILITY_SQL} DESC,`, bindings: [] };
		case MachineBrowseSort.PERFORMANCE:
			return { sql: `${performanceSql(filter.shape)} DESC,`, bindings: [] };
		case MachineBrowseSort.NEWEST:
			return {
				sql: 'COALESCE(machine."listedSince", machine."createdAt") DESC,',
				bindings: [],
			};
		case MachineBrowseSort.NEAREST: {
			if (!origin) return UNORDERED;
			const distance = distanceSql(origin);
			return {
				sql: `${distance.sql} ASC NULLS LAST,`,
				bindings: distance.bindings,
			};
		}
	}
}

function fitsGate(filter: MachineBrowseFilter): Condition {
	const interruptible = workloadGateSql(
		{ ...filter, interruptible: true },
		countedCompute(true)
	);
	const onDemand = workloadGateSql(
		{ ...filter, interruptible: false },
		countedCompute(false)
	);
	if (filter.shape.gpu === 0) {
		return conjunction([
			filter.interruptible ? interruptible : onDemand,
			cpuWorkGate(filter),
		]);
	}
	return {
		sql: `CASE WHEN ${pricedInterruptibleSql(filter)}
			THEN listing."interruptibleEnabled" AND ${interruptible.sql}
			ELSE ${onDemand.sql} END`,
		bindings: [...interruptible.bindings, ...onDemand.bindings],
	};
}

export function machineBrowseQuery(
	filter: MachineBrowseFilter,
	gates: readonly Condition[] = []
): MachineBrowseQuery {
	const host = hostGateSql();
	const fits = fitsGate(filter);
	const verified = verifiedHostMachineCondition();
	const visible = conjunction([
		{ sql: 'machine.state <> ?', bindings: [MachineState.DECOMMISSIONED] },
		{ sql: 'organization."deletedAt" IS NULL', bindings: [] },
		rentableListingCondition(filter.customerOrganizationId),
		{
			sql: `machine.category IS NOT NULL
				AND machine."measuredVcpu" >= ? AND machine."measuredMemoryGib" >= ?
				AND machine."measuredDiskGib" >= ? AND machine."gpuCount" >= ?`,
			bindings: [
				filter.shape.cpu,
				filter.shape.memoryGiB,
				filter.shape.diskGiB,
				filter.shape.gpu,
			],
		},
		...optionalConditions(filter),
		...gates,
	]);
	const order = filter.order ? candidateOrder(filter, filter.order) : UNORDERED;
	return {
		sql: `SELECT machine.id AS machine_id, machine.name,
				machine.country, machine.continent, machine.region,
				machine.latitude, machine.longitude,
				${HOST_DISPLAY_NAME_SQL} AS host_name, machine."organizationId" AS organization_id,
				machine.tier, machine.category, machine."cpuModel" AS cpu_model,
				machine."measuredVcpu" AS vcpu, machine."measuredMemoryGib" AS memory_gib,
				machine."measuredDiskGib" AS disk_gib, machine."gpuType" AS gpu_type,
				machine."gpuCount" AS gpu_count, machine."gpuMemoryGib" AS gpu_memory_gib,
				machine."gpuTflops" AS gpu_tflops,
				machine."gpuUsableMemoryMib" AS gpu_usable_memory_mib,
				machine."gpuCopyMibps" AS gpu_copy_mibps, machine."cpuScorePerVcpu" AS cpu_score_per_vcpu,
				machine."cpuSingleThreadScore" AS cpu_single_thread_score,
				machine."memoryBandwidthMibps" AS memory_bandwidth_mibps,
				machine."memoryLatencyNs" AS memory_latency_ns,
				machine."diskRandomReadIops" AS disk_random_read_iops,
				machine."diskSequentialMibps" AS disk_sequential_mibps,
				machine."diskSequentialWriteMibps" AS disk_sequential_write_mibps,
				machine."diskReadLatencyMicros" AS disk_read_latency_micros,
				machine."diskFsyncLatencyMicros" AS disk_fsync_latency_micros,
				machine."networkDownlinkMbps" AS network_downlink_mbps,
				machine."networkUplinkMbps" AS network_uplink_mbps,
				machine."networkMinRttMs" AS network_min_rtt_ms,
				machine."networkLoadedRttMs" AS network_loaded_rtt_ms,
				machine."networkJitterMs" AS network_jitter_ms,
				machine."measuredAt" AS measured_at, machine."listedSince" AS listed_since,
				machine."createdAt" AS created_at,
				${RELIABILITY_SQL} AS reliability_basis_points,
				COALESCE(assessment."uptimeBasisPoints", 0) AS uptime_basis_points,
				(machine.unschedulable OR machine."withdrawnAt" IS NOT NULL) AS paused,
				card.id AS price_card_id,
				${OFFER_CARD_COLUMNS_SQL},
				COALESCE((${host.sql}), false) AS online,
				COALESCE((${currentAssessmentSql('assessment', 'machine')}), false) AS qualified,
				COALESCE((${fits.sql}), false) AS fits,
				machine."gpuOffered" AS gpu_only,
				${INTERRUPTIBLE_ONLY_SQL} AS interruptible_only,
				${GPU_CONNECTION_SQL} AS gpu_connection,
				${CONTAINER_ISOLATION_SQL} AS container_isolation,
				${verified.sql} AS host_verified
			FROM machine
			JOIN machine_listing listing ON listing."machineId" = machine.id
			JOIN organization ON organization.id = machine."organizationId"
			LEFT JOIN host_profile ON host_profile."organizationId" = organization.id
			LEFT JOIN machine_price_card card ON card.id = listing."currentPriceCardId"
			LEFT JOIN machine_assessment assessment ON assessment."machineId" = machine.id
			WHERE ${visible.sql}
			ORDER BY ${order.sql} machine.id ASC
			LIMIT ?`,
		bindings: [
			...host.bindings,
			...fits.bindings,
			...verified.bindings,
			...visible.bindings,
			...order.bindings,
			filter.limit,
		],
	};
}
