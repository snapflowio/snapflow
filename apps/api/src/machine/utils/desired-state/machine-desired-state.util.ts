/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { canonicalJsonDigest } from '../../../common/utils/canonical-json.util';
import type { SandboxLifecycle } from '../../../sandbox/enums/sandbox-lifecycle.enum';
import type { DesiredSnapshot } from '../../dto/contract/desired-snapshot.dto';
import {
	type DesiredSandbox,
	type MachineSandboxDesiredState,
	machineSandboxDesiredStateSchema,
	type SandboxDirectives,
} from '../../dto/contract/sandbox-desired-state.dto';
import type { SandboxSpec } from '../../dto/contract/sandbox-spec.dto';

export interface DesiredSandboxRecord {
	sandboxId: string;
	assignmentGeneration: number;
	restoreFromBackup: string | null;
	specGeneration: number;
	lifecycle: SandboxLifecycle;
	runtimeSpec: SandboxSpec;
	runtimeSpecDigest: string;
	runtimeDirectives: SandboxDirectives | null;
	hasSecrets: boolean;
}

interface MachineDesiredStateInput {
	revision: string;
	generatedAt: Date;
	expiresAt: Date;
	sandboxes: readonly DesiredSandboxRecord[];
	snapshots: readonly DesiredSnapshot[];
}

function bySandboxId(
	left: DesiredSandboxRecord,
	right: DesiredSandboxRecord
): number {
	if (left.sandboxId === right.sandboxId) return 0;
	return left.sandboxId < right.sandboxId ? -1 : 1;
}

function desiredSandbox(record: DesiredSandboxRecord): DesiredSandbox {
	return {
		sandboxId: record.sandboxId,
		assignmentGeneration: record.assignmentGeneration,
		specGeneration: record.specGeneration,
		lifecycle: record.lifecycle,
		spec: record.runtimeSpec,
		specDigest: record.runtimeSpecDigest,
		directives: record.runtimeDirectives ?? undefined,
		hasSecrets: record.hasSecrets,
		restoreFromBackup: record.restoreFromBackup ?? undefined,
	};
}

export function machineDesiredStateDocument(
	input: MachineDesiredStateInput
): MachineSandboxDesiredState {
	const document = {
		revision: Number(input.revision),
		generatedAt: input.generatedAt.toISOString(),
		expiresAt: input.expiresAt.toISOString(),
		sandboxes: [...input.sandboxes].sort(bySandboxId).map(desiredSandbox),
		snapshots: [...input.snapshots],
	};
	return machineSandboxDesiredStateSchema.parse({
		...document,
		digest: canonicalJsonDigest(document),
	});
}
