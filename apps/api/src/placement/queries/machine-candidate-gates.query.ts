/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ORGANIZATION_ROLE,
	ORGANIZATION_ROLE_SEPARATOR,
} from '@snapflow/organization-access';
import { WORKLOAD_LIFECYCLE_FEATURE } from '@snapflow/schemas/workload/constants/workload.constants';
import type { LocationConstraint } from '../../location/types/geo-location.types';
import {
	constrainedContinents,
	constrainedCountries,
} from '../../location/utils/location-constraint.util';
import { MachineRuntimeFeature } from '../../machine/enums/machine-runtime-feature.enum';
import { machineTrustPlacementCondition } from '../../machine/queries/machine-placement-trust.query';
import type {
	GetMachineParams,
	PlacementRequest,
	WorkloadRequirements,
} from '../../machine/types/machine-scheduling.types';
import {
	containerIsolationSql,
	HYPERVISOR_AVAILABLE_SQL,
} from '../../machine/utils/machine-tenancy.util';
import { MACHINE_TIER_ORDER } from '../../marketplace/constants/marketplace.constants';
import { PlacementKind } from '../../marketplace/enums/placement-kind.enum';
import {
	hostGateSql,
	type SqlFragment,
} from '../../marketplace/queries/machine-eligibility.query';
import { verifiedHostMachineCondition } from '../../marketplace/queries/verified-host.query';
import { RENTER_LISTING_SQL } from '../../marketplace/utils/listings/listing-offer.util';
import { SnapshotMachineState } from '../../snapshot/enums/snapshot-machine-state.enum';
import { SystemRole } from '../../user/enums/system-role.enum';
import type { GuestCapability } from '../../workload/enums/guest-capability.enum';
import type { GpuPart, LocalityPart } from '../types/machine-candidate.types';
import { type CpuWorkParams, cpuWorkGate } from './cpu-work-gate.query';

const MINIMUM_TIER_SQL =
	'array_position(ARRAY[?]::varchar[], machine.tier) >= array_position(ARRAY[?]::varchar[], ?::varchar)';

const CONTAINER_ISOLATION_SQL = containerIsolationSql('machine');

const TRUSTED_MACHINE_SQL = `machine."restrictedAt" IS NULL
	AND NOT ${CONTAINER_ISOLATION_SQL}
	AND ${HYPERVISOR_AVAILABLE_SQL}
	AND machine."organizationId" IN (
		SELECT member."organizationId" FROM member
		JOIN "user" administrator ON administrator.id = member."userId"
		WHERE administrator.role = ? AND ? = ANY(string_to_array(member.role, ?))
	)`;

const ALWAYS = 'TRUE';

export const NO_GATE: SqlFragment = { sql: '', bindings: [] };

export const TRAFFIC_CAP_GATE: SqlFragment = {
	sql: 'listing."trafficCapReachedAt" IS NULL',
	bindings: [],
};

export const INTERRUPTIBLE_GATE: SqlFragment = {
	sql: 'listing."interruptibleEnabled"',
	bindings: [],
};

const HYPERVISOR_GATE: SqlFragment = {
	sql: HYPERVISOR_AVAILABLE_SQL,
	bindings: [],
};

export function conjunction(parts: readonly SqlFragment[]): SqlFragment {
	const filled = parts.filter(({ sql }) => sql.length > 0);
	return {
		sql:
			filled.length === 0
				? ALWAYS
				: filled.map(({ sql }) => `(${sql})`).join('\n AND '),
		bindings: filled.flatMap(({ bindings }) => bindings),
	};
}

function canonicalCapabilities(
	capabilities: readonly GuestCapability[] | undefined
): GuestCapability[] {
	return [...new Set(capabilities ?? [])].sort();
}

export function placementHostGate(
	params: GetMachineParams,
	machineIds: readonly string[] | undefined
): SqlFragment {
	const parts: SqlFragment[] = [hostGateSql()];
	const excluded = (params.excludedMachineIds ?? []).filter(Boolean);
	if (excluded.length > 0) {
		parts.push({
			sql: 'machine.id <> ALL(ARRAY[?]::uuid[])',
			bindings: [excluded],
		});
	}
	if (machineIds !== undefined) {
		parts.push({
			sql: 'machine.id = ANY(ARRAY[?]::uuid[])',
			bindings: [machineIds],
		});
	}
	parts.push(machineTrustPlacementCondition(params.workloadFingerprint));
	return conjunction(parts);
}

export function runtimeGate(params: WorkloadRequirements): SqlFragment {
	const parts: SqlFragment[] = [];
	if (params.mode !== undefined) {
		parts.push(HYPERVISOR_GATE);
	}
	const volumeIds = params.volumeIds ?? [];
	if (params.requiresVolumes || volumeIds.length > 0) {
		parts.push({
			sql: `jsonb_exists(machine."runtimeCapabilities"->'features', ?)`,
			bindings: [MachineRuntimeFeature.VOLUME],
		});
	}
	if (params.workloadLifecycle) {
		parts.push({
			sql: `jsonb_exists(machine."runtimeCapabilities"->'workloadFeatures', ?)`,
			bindings: [WORKLOAD_LIFECYCLE_FEATURE],
		});
	}
	if (volumeIds.length > 0) {
		parts.push({
			sql: `NOT EXISTS (SELECT 1 FROM volume WHERE volume.id = ANY(ARRAY[?]::uuid[]) AND volume."homeMachineId" IS NOT NULL AND volume."homeMachineId" <> machine.id)`,
			bindings: [[...volumeIds]],
		});
	}
	const movedVolumeIds = params.movedVolumeIds ?? [];
	if (movedVolumeIds.length > 0) {
		parts.push({
			sql: `NOT ${CONTAINER_ISOLATION_SQL} OR NOT EXISTS (
				SELECT 1 FROM volume
				LEFT JOIN machine source ON source.id = volume."homeMachineId"
				WHERE volume.id = ANY(ARRAY[?]::uuid[]) AND NOT ${containerIsolationSql('source')})`,
			bindings: [[...movedVolumeIds]],
		});
	}
	for (const capability of params.capabilities ?? []) {
		parts.push({
			sql: `EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(machine."runtimeCapabilities"->'platformArtifacts', '[]'::jsonb)) AS artifact WHERE jsonb_exists(artifact->'capabilities', ?))`,
			bindings: [capability],
		});
	}
	return conjunction(parts);
}

function locationGate(constraints: readonly LocationConstraint[]): SqlFragment {
	const countries = constrainedCountries(constraints);
	const continents = constrainedContinents(constraints);
	const alternatives: SqlFragment[] = [];
	if (countries.length > 0) {
		alternatives.push({
			sql: 'machine.country = ANY(ARRAY[?]::varchar[])',
			bindings: [countries],
		});
	}
	if (continents.length > 0) {
		alternatives.push({
			sql: 'machine.continent::text = ANY(ARRAY[?]::varchar[])',
			bindings: [continents],
		});
	}
	return {
		sql: alternatives.map(({ sql }) => `(${sql})`).join(' OR '),
		bindings: alternatives.flatMap(({ bindings }) => bindings),
	};
}

export function marketplaceGate(
	customerOrganizationId: string | null,
	placement: PlacementRequest
): SqlFragment {
	if (
		placement.kind === PlacementKind.FLEXIBLE &&
		placement.trustedMachinesOnly
	) {
		return {
			sql: TRUSTED_MACHINE_SQL,
			bindings: [
				SystemRole.ADMIN,
				ORGANIZATION_ROLE.OWNER,
				ORGANIZATION_ROLE_SEPARATOR,
			],
		};
	}
	const parts: SqlFragment[] = [
		{
			sql: `${RENTER_LISTING_SQL.sql} AND ${HYPERVISOR_AVAILABLE_SQL} AND machine."organizationId" IS DISTINCT FROM ?`,
			bindings: [...RENTER_LISTING_SQL.bindings, customerOrganizationId],
		},
	];
	if (placement.kind === PlacementKind.PINNED) {
		parts.push({ sql: 'machine.id = ?', bindings: [placement.machineId] });
		return conjunction(parts);
	}
	if (!placement.allowContainerIsolation) {
		parts.push({ sql: `NOT ${CONTAINER_ISOLATION_SQL}`, bindings: [] });
	}
	if (placement.locations.length > 0) {
		parts.push(locationGate(placement.locations));
	}
	if (placement.category !== undefined) {
		parts.push({
			sql: 'machine.category = ?',
			bindings: [placement.category],
		});
	}
	if (placement.minimumTier !== undefined) {
		parts.push({
			sql: MINIMUM_TIER_SQL,
			bindings: [MACHINE_TIER_ORDER, MACHINE_TIER_ORDER, placement.minimumTier],
		});
	}
	return conjunction(parts);
}

export function placementPolicyGate({
	placementPolicy,
}: Pick<GetMachineParams, 'placementPolicy'>): SqlFragment {
	if (!placementPolicy) return NO_GATE;
	const parts: SqlFragment[] = [];
	if (placementPolicy.allowedCountries.length > 0) {
		parts.push({
			sql: 'machine.country = ANY(ARRAY[?]::varchar[])',
			bindings: [placementPolicy.allowedCountries],
		});
	}
	if (placementPolicy.verifiedOnly) {
		parts.push(verifiedHostMachineCondition());
	}
	return parts.length === 0 ? NO_GATE : conjunction(parts);
}

export function gpuMemoryGate(placement: PlacementRequest): SqlFragment {
	return placement.minimumGpuMemoryGiB === undefined
		? NO_GATE
		: {
				sql: 'machine."gpuMemoryGib" >= ?',
				bindings: [placement.minimumGpuMemoryGiB],
			};
}

export type GpuGateParams = CpuWorkParams &
	Pick<GetMachineParams, 'gpu' | 'gpuType'>;

export function gpuGate(params: GpuGateParams): GpuPart {
	const noPriority = { sql: '0', bindings: [] };
	if (params.gpu <= 0) {
		return { gate: cpuWorkGate(params), priority: noPriority };
	}
	if (Array.isArray(params.gpuType) && params.gpuType.length > 0) {
		const gpuTypes = [...new Set(params.gpuType)];
		return {
			gate: {
				sql: 'machine."gpuType" = ANY(ARRAY[?]::varchar[])',
				bindings: [gpuTypes],
			},
			priority: {
				sql: `CASE ${gpuTypes
					.map(() => 'WHEN machine."gpuType" = ? THEN ?')
					.join(' ')} ELSE ? END`,
				bindings: [
					...gpuTypes.flatMap((gpuType, index) => [gpuType, index]),
					gpuTypes.length,
				],
			},
		};
	}
	if (typeof params.gpuType === 'string') {
		return {
			gate: { sql: 'machine."gpuType" = ?', bindings: [params.gpuType] },
			priority: noPriority,
		};
	}
	return { gate: NO_GATE, priority: noPriority };
}

function preparedTemplateEligible(params: GetMachineParams): boolean {
	return (
		params.mode !== undefined &&
		params.gpu === 0 &&
		!params.requiresVolumes &&
		(params.volumeIds ?? []).length === 0
	);
}

export function locality(params: GetMachineParams): LocalityPart {
	const part: LocalityPart = {
		join: { sql: '', bindings: [] },
		snapshotPresent: '0',
		templatePrepared: { sql: '0', bindings: [] },
		gate: { sql: '', bindings: [] },
	};
	if (params.snapshotRef === undefined) return part;
	part.join = {
		sql: `LEFT JOIN snapshot_machine ON snapshot_machine."machineId" = machine.id
		AND snapshot_machine."snapshotRef" = ? AND snapshot_machine.state = ?`,
		bindings: [params.snapshotRef, SnapshotMachineState.PRESENT],
	};
	part.snapshotPresent =
		'CASE WHEN snapshot_machine.id IS NOT NULL THEN 1 ELSE 0 END';
	if (params.snapshotRequired) {
		part.gate = { sql: 'snapshot_machine.id IS NOT NULL', bindings: [] };
	}
	if (preparedTemplateEligible(params)) {
		const capabilities = JSON.stringify(
			canonicalCapabilities(params.capabilities)
		);
		part.templatePrepared = {
			sql: `CASE WHEN snapshot_machine."preparedTemplate" IS NOT NULL
				AND (snapshot_machine."preparedTemplate"->>'cpuQuota')::integer = ?
				AND (snapshot_machine."preparedTemplate"->>'memoryQuota')::integer = ?
				AND (snapshot_machine."preparedTemplate"->>'storageQuota')::integer = ?
				AND COALESCE(snapshot_machine."preparedTemplate"->'capabilities', '[]'::jsonb) @> CAST(? AS jsonb)
				AND CAST(? AS jsonb) @> COALESCE(snapshot_machine."preparedTemplate"->'capabilities', '[]'::jsonb)
				AND jsonb_exists(machine."runtimeCapabilities"->'preparedTemplateKeys', snapshot_machine."preparedTemplate"->>'key')
			THEN 1 ELSE 0 END`,
			bindings: [
				params.cpu ?? 0,
				params.memoryGiB ?? 0,
				params.diskGiB ?? 0,
				capabilities,
				capabilities,
			],
		};
	}
	return part;
}
