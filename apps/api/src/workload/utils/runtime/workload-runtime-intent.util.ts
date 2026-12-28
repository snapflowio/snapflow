/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { jsonValue } from '../../../common/utils/canonical-json.util';
import type { WorkloadDirectives } from '../../../machine/dto/contract/workload-desired-state.dto';
import { RUNNING_LIFECYCLES } from '../../constants/workload-state-machine.constants';
import type { Workload } from '../../entities/workload.entity';
import { WorkloadLifecycle } from '../../enums/workload-lifecycle.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import type { ImageRegistries } from '../../types/image-registries.types';
import {
	encodeWorkloadSpec,
	type WorkloadSpecRow,
	type WorkloadSpecTemplate,
} from './workload-runtime-spec.util';

export interface WorkloadRuntimeIntent {
	lifecycle: WorkloadLifecycle;
	spec?: WorkloadSpecTemplate;
	registries?: ImageRegistries;
	recovery?: WorkloadDirectives['recovery'];
	restoreFromBackup?: string;
}

export const STARTED_RUNTIME_INTENT: WorkloadRuntimeIntent = {
	lifecycle: WorkloadLifecycle.STARTED,
};

export const STOPPED_RUNTIME_INTENT: WorkloadRuntimeIntent = {
	lifecycle: WorkloadLifecycle.STOPPED,
};

export function failedRuntimeIntent(
	previous: Pick<Workload, 'state'>,
	next: Pick<Workload, 'state' | 'machineId' | 'runtimeLifecycle'>
): WorkloadRuntimeIntent | undefined {
	const stopsRuntime =
		next.state === WorkloadState.ERROR &&
		previous.state !== WorkloadState.ERROR &&
		next.machineId !== null &&
		next.runtimeLifecycle !== null &&
		RUNNING_LIFECYCLES.has(next.runtimeLifecycle);
	return stopsRuntime ? STOPPED_RUNTIME_INTENT : undefined;
}

export function inPlaceRecoveryIntent(
	workload: Pick<Workload, 'errorReason' | 'backupErrorReason'>
): WorkloadRuntimeIntent {
	return {
		lifecycle: WorkloadLifecycle.STOPPED,
		recovery: {
			errorReason: workload.errorReason ?? undefined,
			backupErrorReason: workload.backupErrorReason ?? undefined,
		},
	};
}

type RuntimeIntentFields = Pick<
	Workload,
	| 'specGeneration'
	| 'runtimeLifecycle'
	| 'runtimeSpec'
	| 'runtimeSpecDigest'
	| 'runtimeDirectives'
	| 'runtimeRegistries'
>;

type RuntimeIntentRow = WorkloadSpecRow &
	Pick<Workload, 'specGeneration' | 'stopRequest'>;

export function runtimeIntentUpdate(
	row: RuntimeIntentRow,
	intent: WorkloadRuntimeIntent
): Partial<RuntimeIntentFields> {
	return {
		specGeneration: row.specGeneration + 1,
		runtimeLifecycle: intent.lifecycle,
		runtimeDirectives: workloadDirectives(row, intent),
		...(intent.spec && encodeWorkloadSpec(intent.spec, row)),
		...(intent.registries && { runtimeRegistries: intent.registries }),
	};
}

function workloadDirectives(
	{ stopRequest }: Pick<Workload, 'stopRequest'>,
	{ lifecycle, recovery }: WorkloadRuntimeIntent
): WorkloadDirectives | null {
	const stop = lifecycle === WorkloadLifecycle.STOPPED ? stopRequest : null;
	const forceStop = stop?.force ?? false;
	const stopGracePeriodSeconds = stop?.gracePeriodSeconds;
	if (!forceStop && !recovery && stopGracePeriodSeconds === undefined) {
		return null;
	}
	return jsonValue({ forceStop, stopGracePeriodSeconds, recovery });
}
