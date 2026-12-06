/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { jsonValue } from '../../../common/utils/canonical-json.util';
import type { Sandbox } from '../../../sandbox/entities/sandbox.entity';
import { SandboxLifecycle } from '../../../sandbox/enums/sandbox-lifecycle.enum';
import type { SandboxDirectives } from '../../dto/contract/sandbox-desired-state.dto';
import type { SandboxSpec } from '../../dto/contract/sandbox-spec.dto';
import { encodeSandboxSpec } from './sandbox-runtime-spec.util';

export interface SandboxRuntimeIntent {
	lifecycle: SandboxLifecycle;
	spec?: SandboxSpec;
	registryId?: string | null;
	directives?: Partial<SandboxDirectives>;
	restoreFromBackup?: string;
}

export function inPlaceRecoveryIntent(
	sandbox: Pick<Sandbox, 'errorReason' | 'backupErrorReason'>
): SandboxRuntimeIntent {
	return {
		lifecycle: SandboxLifecycle.STOPPED,
		directives: {
			recovery: {
				errorReason: sandbox.errorReason ?? undefined,
				backupErrorReason: sandbox.backupErrorReason ?? undefined,
			},
		},
	};
}

type RuntimeIntentFields = Pick<
	Sandbox,
	| 'specGeneration'
	| 'runtimeLifecycle'
	| 'runtimeSpec'
	| 'runtimeSpecDigest'
	| 'runtimeDirectives'
	| 'runtimeRegistryId'
>;

export function runtimeIntentUpdate(
	sandbox: Pick<Sandbox, 'specGeneration'>,
	intent: SandboxRuntimeIntent
): Partial<RuntimeIntentFields> {
	const update: Partial<RuntimeIntentFields> = {
		specGeneration: sandbox.specGeneration + 1,
		runtimeLifecycle: intent.lifecycle,
		runtimeDirectives: encodeSandboxDirectives(intent.directives),
	};
	if (intent.spec) Object.assign(update, encodeSandboxSpec(intent.spec));
	if (intent.registryId !== undefined) {
		update.runtimeRegistryId = intent.registryId;
	}
	return update;
}

function encodeSandboxDirectives(
	directives: Partial<SandboxDirectives> | undefined
): SandboxDirectives | null {
	if (!directives || (!directives.forceStop && !directives.recovery)) {
		return null;
	}
	return jsonValue({
		forceStop: directives.forceStop ?? false,
		recovery: directives.recovery,
	});
}
