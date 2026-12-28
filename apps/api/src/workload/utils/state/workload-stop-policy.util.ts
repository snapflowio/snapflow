/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import type { CommittedEventPublisher } from '../../../infra/database/services/committed-event-publisher.service';
import { enqueueAbuseDestructionEvidence } from '../../../notification/utils/notice-outbox.util';
import { WorkloadEvents } from '../../constants/workload-events.constants';
import { GRACEFUL_STOP } from '../../constants/workload-stop.constants';
import { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import type { WorkloadStopCause } from '../../enums/workload-stop-cause.enum';
import { WorkloadDestroyedEvent } from '../../events/workload-destroyed.event';
import { WorkloadStoppedEvent } from '../../events/workload-stopped.event';
import type { WorkloadRuntimeIntent } from '../runtime/workload-runtime-intent.util';

export interface LifecyclePolicyChange {
	updateData: Partial<Workload>;
	runtimeIntent?: WorkloadRuntimeIntent;
	persistRelated?: (manager: EntityManager) => Promise<void>;
	publish?: (events: CommittedEventPublisher, updated: Workload) => void;
}

export const BULK_STOPPABLE_WORKLOADS: readonly FilterQuery<Workload>[] = [
	{
		state: WorkloadState.STARTED,
		desiredState: WorkloadDesiredState.STARTED,
		pending: false,
	},
	{
		state: WorkloadState.PAUSED,
		desiredState: WorkloadDesiredState.PAUSED,
		pending: false,
	},
	{
		state: WorkloadState.PAUSED,
		desiredState: WorkloadDesiredState.STARTED,
		pausedForPayment: true,
	},
];

export function bulkStopGuard(
	workload: Pick<Workload, 'pending' | 'pausedForPayment' | 'state'>
): FilterQuery<Workload> {
	return {
		pending: workload.pending,
		pausedForPayment: workload.pausedForPayment,
		state: workload.state,
	};
}

function publishStopped(
	events: CommittedEventPublisher,
	updated: Workload
): void {
	events.publish(WorkloadEvents.STOPPED, new WorkloadStoppedEvent(updated));
}

export function deletePolicy(workload: Workload): LifecyclePolicyChange {
	return {
		updateData: Workload.getSoftDeleteUpdate(workload),
		persistRelated: (manager) =>
			enqueueAbuseDestructionEvidence(manager, workload.id),
		publish: (events, updated) =>
			events.publish(
				WorkloadEvents.DESTROYED,
				new WorkloadDestroyedEvent(updated)
			),
	};
}

export function stopPolicy(
	cause: WorkloadStopCause | null = null
): LifecyclePolicyChange {
	return {
		updateData: {
			pending: true,
			desiredState: WorkloadDesiredState.STOPPED,
			...(cause && { stopRequest: { ...GRACEFUL_STOP, cause } }),
		},
		publish: publishStopped,
	};
}
