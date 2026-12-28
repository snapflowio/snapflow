/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { FlushMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { SPEC_APPLYING_LIFECYCLES } from '../constants/workload-state-machine.constants';
import { Workload } from '../entities/workload.entity';
import {
	runtimeIntentUpdate,
	type WorkloadRuntimeIntent,
} from '../utils/runtime/workload-runtime-intent.util';

export type RuntimeIntentSource =
	| WorkloadRuntimeIntent
	| ((machineId: string) => Promise<WorkloadRuntimeIntent>);

export async function resolveRuntimeIntent(
	next: Pick<Workload, 'id' | 'machineId'>,
	source: RuntimeIntentSource
): Promise<WorkloadRuntimeIntent> {
	if (!next.machineId) {
		throw new Error(
			`Workload ${next.id} has no machine to converge a runtime intent`
		);
	}
	return typeof source === 'function' ? source(next.machineId) : source;
}

export async function intentChanges(
	manager: EntityManager,
	next: Parameters<typeof runtimeIntentUpdate>[0] & Pick<Workload, 'id'>,
	intent: WorkloadRuntimeIntent
): Promise<Partial<Workload>> {
	if (intent.spec || !SPEC_APPLYING_LIFECYCLES.has(intent.lifecycle)) {
		return runtimeIntentUpdate(next, intent);
	}
	const { runtimeSpec } = await manager.findOneOrFail(
		Workload,
		{ id: next.id },
		{
			fields: ['runtimeSpec'],
			disableIdentityMap: true,
			flushMode: FlushMode.COMMIT,
		}
	);
	return runtimeIntentUpdate(next, {
		...intent,
		spec: runtimeSpec ?? undefined,
	});
}
