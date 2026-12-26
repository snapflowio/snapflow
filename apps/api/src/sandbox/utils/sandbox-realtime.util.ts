/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import type { RealtimeBroadcast } from '../../notification/types/realtime-broadcast.types';
import type { Workload } from '../../workload/entities/workload.entity';
import type { WorkloadPersistedUpdateEvent } from '../../workload/events/workload-persisted-update.event';

export function sandboxCreatedBroadcasts(
	workload: Pick<Workload, 'ownerId'>
): RealtimeBroadcast[] {
	return [
		{
			topic: REALTIME_TOPIC.SANDBOX_CREATED,
			data: { sandboxId: workload.ownerId },
		},
	];
}

export function sandboxUpdateBroadcasts({
	workload,
	previous,
}: Pick<
	WorkloadPersistedUpdateEvent,
	'workload' | 'previous'
>): RealtimeBroadcast[] {
	const sandboxId = workload.ownerId;
	const broadcasts: RealtimeBroadcast[] = [];
	if (previous.state !== workload.state) {
		broadcasts.push({
			topic: REALTIME_TOPIC.SANDBOX_STATE_UPDATED,
			data: { sandboxId, oldState: previous.state, newState: workload.state },
		});
	}
	if (previous.desiredState !== workload.desiredState) {
		broadcasts.push({
			topic: REALTIME_TOPIC.SANDBOX_DESIRED_STATE_UPDATED,
			data: {
				sandboxId,
				oldDesiredState: previous.desiredState,
				newDesiredState: workload.desiredState,
			},
		});
	}
	return broadcasts;
}
