/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import { canonicalJsonDigest } from '../../../common/utils/canonical-json.util';
import type { Workload } from '../../../workload/entities/workload.entity';
import type { WorkloadPlacement } from '../../../workload/entities/workload-placement.entity';
import { WorkloadOwnerKind } from '../../../workload/enums/workload-owner-kind.enum';
import type { DesiredImage } from '../../dto/contract/desired-image.dto';
import {
	type DesiredWorkload,
	desiredWorkloadSchema,
	type MachineWorkloadDesiredState,
	machineWorkloadDesiredStateSchema,
	type WithheldWorkload,
	type WorkloadEnvironment,
	type WorkloadOwner,
} from '../../dto/contract/workload-desired-state.dto';
import { WithheldWorkloadReason } from '../../enums/withheld-workload-reason.enum';

export type DesiredWorkloadFields = Pick<
	Workload,
	| 'id'
	| 'ownerKind'
	| 'ownerId'
	| 'specGeneration'
	| 'runtimeLifecycle'
	| 'runtimeSpec'
	| 'runtimeSpecDigest'
	| 'runtimeDirectives'
>;

type DesiredPlacementFields = Pick<
	WorkloadPlacement,
	'assignmentGeneration' | 'restoreFromBackup'
>;

export interface WithheldDesiredWorkload extends WithheldWorkload {
	detail: string;
}

export type DesiredWorkloadOutcome =
	| { desired: DesiredWorkload }
	| { withheld: WithheldDesiredWorkload };

interface MachineDesiredStateInput {
	revision: string;
	generatedAt: Date;
	expiresAt: Date;
	workloads: readonly DesiredWorkload[];
	withheldWorkloads: readonly WithheldWorkload[];
	images: readonly DesiredImage[];
	environments: readonly WorkloadEnvironment[];
	volumeIds: readonly string[];
}

function withheld(
	workloadId: string,
	reason: WithheldWorkloadReason,
	detail: string
): DesiredWorkloadOutcome {
	return { withheld: { workloadId, reason, detail } };
}

function workloadOwner(
	workload: Pick<Workload, 'ownerKind' | 'ownerId'>
): WorkloadOwner {
	switch (workload.ownerKind) {
		case WorkloadOwnerKind.SANDBOX:
			return { sandboxId: workload.ownerId };
		case WorkloadOwnerKind.SERVICE:
			return { serviceId: workload.ownerId };
		case WorkloadOwnerKind.PREVIEW:
		case WorkloadOwnerKind.BUILD:
		case WorkloadOwnerKind.SPOT_CHECK:
			return {};
	}
}

export function desiredWorkloadOutcome(
	workload: DesiredWorkloadFields,
	placement: DesiredPlacementFields | undefined,
	hasSecrets: boolean
): DesiredWorkloadOutcome {
	if (placement === undefined) {
		return withheld(
			workload.id,
			WithheldWorkloadReason.PLACEMENT_MISSING,
			'The workload has a runtime intent without an active placement'
		);
	}
	if (
		workload.runtimeLifecycle === null ||
		!workload.runtimeSpec ||
		!workload.runtimeSpecDigest
	) {
		return withheld(
			workload.id,
			WithheldWorkloadReason.SPEC_MISSING,
			'The workload has a runtime intent without a spec and its digest'
		);
	}
	if (
		canonicalJsonDigest(workload.runtimeSpec) !== workload.runtimeSpecDigest
	) {
		return withheld(
			workload.id,
			WithheldWorkloadReason.SPEC_DIGEST_MISMATCH,
			'The stored spec digest does not match the stored spec'
		);
	}
	const desired: DesiredWorkload = {
		workloadId: workload.id,
		kind: workload.ownerKind,
		owner: workloadOwner(workload),
		assignmentGeneration: placement.assignmentGeneration,
		specGeneration: workload.specGeneration,
		lifecycle: workload.runtimeLifecycle,
		spec: workload.runtimeSpec,
		specDigest: workload.runtimeSpecDigest,
		directives: workload.runtimeDirectives ?? undefined,
		hasSecrets,
		restoreFromBackup: placement.restoreFromBackup ?? undefined,
	};
	const parsed = desiredWorkloadSchema.safeParse(desired);
	return parsed.success
		? { desired }
		: withheld(
				workload.id,
				WithheldWorkloadReason.CONTRACT_VIOLATION,
				z.prettifyError(parsed.error)
			);
}

function byWorkloadId(
	left: Pick<WithheldWorkload, 'workloadId'>,
	right: Pick<WithheldWorkload, 'workloadId'>
): number {
	if (left.workloadId === right.workloadId) return 0;
	return left.workloadId < right.workloadId ? -1 : 1;
}

export function machineDesiredStateDocument(
	input: MachineDesiredStateInput
): MachineWorkloadDesiredState {
	const document = {
		revision: Number(input.revision),
		generatedAt: input.generatedAt.toISOString(),
		expiresAt: input.expiresAt.toISOString(),
		workloads: [...input.workloads].sort(byWorkloadId),
		withheldWorkloads: input.withheldWorkloads
			.map(({ workloadId, reason }) => ({ workloadId, reason }))
			.sort(byWorkloadId),
		images: [...input.images],
		environments: [...input.environments],
		volumes: [
			...new Set([
				...input.volumeIds,
				...input.workloads.flatMap(({ spec }) =>
					spec.volumes.map(({ volumeId }) => volumeId)
				),
			]),
		].sort(),
	};
	return machineWorkloadDesiredStateSchema.parse({
		...document,
		digest: canonicalJsonDigest(document),
	});
}
