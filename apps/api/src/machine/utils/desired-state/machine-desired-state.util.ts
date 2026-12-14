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
import type { Sandbox } from '../../../sandbox/entities/sandbox.entity';
import type { SandboxPlacement } from '../../../sandbox/entities/sandbox-placement.entity';
import type { DesiredSnapshot } from '../../dto/contract/desired-snapshot.dto';
import {
	type DesiredSandbox,
	desiredSandboxSchema,
	type MachineSandboxDesiredState,
	machineSandboxDesiredStateSchema,
	type WithheldSandbox,
} from '../../dto/contract/sandbox-desired-state.dto';
import { DesiredSandboxWithheldReason } from '../../enums/desired-sandbox-withheld-reason.enum';

export type DesiredSandboxFields = Pick<
	Sandbox,
	| 'id'
	| 'specGeneration'
	| 'runtimeLifecycle'
	| 'runtimeSpec'
	| 'runtimeSpecDigest'
	| 'runtimeDirectives'
>;

type DesiredPlacementFields = Pick<
	SandboxPlacement,
	'assignmentGeneration' | 'restoreFromBackup'
>;

export interface WithheldDesiredSandbox extends WithheldSandbox {
	detail: string;
}

export type DesiredSandboxOutcome =
	| { desired: DesiredSandbox }
	| { withheld: WithheldDesiredSandbox };

interface MachineDesiredStateInput {
	revision: string;
	generatedAt: Date;
	expiresAt: Date;
	sandboxes: readonly DesiredSandbox[];
	withheldSandboxes: readonly WithheldSandbox[];
	snapshots: readonly DesiredSnapshot[];
}

function withheld(
	sandboxId: string,
	reason: DesiredSandboxWithheldReason,
	detail: string
): DesiredSandboxOutcome {
	return { withheld: { sandboxId, reason, detail } };
}

export function desiredSandboxOutcome(
	sandbox: DesiredSandboxFields,
	placement: DesiredPlacementFields | undefined,
	hasSecrets: boolean
): DesiredSandboxOutcome {
	if (placement === undefined) {
		return withheld(
			sandbox.id,
			DesiredSandboxWithheldReason.PLACEMENT_MISSING,
			'The sandbox has a runtime intent without an active placement'
		);
	}
	if (
		sandbox.runtimeLifecycle === null ||
		!sandbox.runtimeSpec ||
		!sandbox.runtimeSpecDigest
	) {
		return withheld(
			sandbox.id,
			DesiredSandboxWithheldReason.SPEC_MISSING,
			'The sandbox has a runtime intent without a spec and its digest'
		);
	}
	if (canonicalJsonDigest(sandbox.runtimeSpec) !== sandbox.runtimeSpecDigest) {
		return withheld(
			sandbox.id,
			DesiredSandboxWithheldReason.SPEC_DIGEST_MISMATCH,
			'The stored spec digest does not match the stored spec'
		);
	}
	const desired: DesiredSandbox = {
		sandboxId: sandbox.id,
		assignmentGeneration: placement.assignmentGeneration,
		specGeneration: sandbox.specGeneration,
		lifecycle: sandbox.runtimeLifecycle,
		spec: sandbox.runtimeSpec,
		specDigest: sandbox.runtimeSpecDigest,
		directives: sandbox.runtimeDirectives ?? undefined,
		hasSecrets,
		restoreFromBackup: placement.restoreFromBackup ?? undefined,
	};
	const parsed = desiredSandboxSchema.safeParse(desired);
	return parsed.success
		? { desired }
		: withheld(
				sandbox.id,
				DesiredSandboxWithheldReason.CONTRACT_VIOLATION,
				z.prettifyError(parsed.error)
			);
}

function bySandboxId(
	left: Pick<WithheldSandbox, 'sandboxId'>,
	right: Pick<WithheldSandbox, 'sandboxId'>
): number {
	if (left.sandboxId === right.sandboxId) return 0;
	return left.sandboxId < right.sandboxId ? -1 : 1;
}

export function machineDesiredStateDocument(
	input: MachineDesiredStateInput
): MachineSandboxDesiredState {
	const document = {
		revision: Number(input.revision),
		generatedAt: input.generatedAt.toISOString(),
		expiresAt: input.expiresAt.toISOString(),
		sandboxes: [...input.sandboxes].sort(bySandboxId),
		withheldSandboxes: input.withheldSandboxes
			.map(({ sandboxId, reason }) => ({ sandboxId, reason }))
			.sort(bySandboxId),
		snapshots: [...input.snapshots],
	};
	return machineSandboxDesiredStateSchema.parse({
		...document,
		digest: canonicalJsonDigest(document),
	});
}
