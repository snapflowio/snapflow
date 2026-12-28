/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type OrganizationUsageOverview,
	PlacementKind,
	type Snapshot,
} from '@snapflow/api-client';
import { joinsEnvironmentNetwork } from '#lib/features/sandboxes/lib/sandbox-environment.ts';
import {
	ANY_GPU_MODEL,
	gpuModelOptions,
} from '#lib/features/workloads/lib/gpu.ts';
import { type CreateSandboxValues, SOURCE } from './create-sandbox-schema.ts';

export type CreateSandboxFieldCorrections = Partial<
	Pick<CreateSandboxValues, 'gpu' | 'gpuType'>
>;

export const PLACEMENT_KIND_LABELS = {
	[PlacementKind.Flexible]: 'Any matching machine',
	[PlacementKind.Pinned]: 'Specific machine',
} as const satisfies Record<PlacementKind, string>;

const JOINED_PLACEMENT_LABEL = 'Machine of the environment';

export function placementLabel(values: CreateSandboxValues): string {
	return joinsEnvironmentNetwork(values)
		? JOINED_PLACEMENT_LABEL
		: PLACEMENT_KIND_LABELS[values.placementKind];
}

export function snapshotNamed(
	snapshots: readonly Snapshot[],
	name: string
): Snapshot | undefined {
	return snapshots.find((snapshot) => snapshot.name === name);
}

export function gpuOptionsFor(usage: OrganizationUsageOverview | undefined) {
	return gpuModelOptions(usage?.quotaUsage.allowedGpuTypes);
}

export function gpuAvailableFor(
	usage: OrganizationUsageOverview | undefined
): boolean {
	return (usage?.quotaUsage.totalGpuQuota ?? 0) > 0;
}

export function sandboxUsesGpu(
	values: CreateSandboxValues,
	snapshot: Pick<Snapshot, 'gpu'> | undefined
): boolean {
	return values.source === SOURCE.IMAGE ? values.gpu : (snapshot?.gpu ?? 0) > 0;
}

export function fieldCorrectionsFor(
	usage: OrganizationUsageOverview | undefined,
	values: CreateSandboxValues
): CreateSandboxFieldCorrections {
	const corrections: CreateSandboxFieldCorrections = {};
	const offersGpu = values.source === SOURCE.IMAGE && gpuAvailableFor(usage);
	if (values.gpu && !offersGpu) corrections.gpu = false;
	if (values.gpuType && !(values.gpu && offersGpu)) {
		corrections.gpuType = ANY_GPU_MODEL;
	}
	return corrections;
}
