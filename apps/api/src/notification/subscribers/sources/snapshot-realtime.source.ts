/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import { Snapshot } from '../../../snapshot/entities/snapshot.entity';
import { SnapshotState } from '../../../snapshot/enums/snapshot-state.enum';
import {
	enumGuard,
	organizationBroadcast,
	outboxSource,
} from '../../utils/realtime-outbox-source.util';

const isSnapshotState = enumGuard(SnapshotState);

export const snapshotRealtimeSource = outboxSource(Snapshot, {
	created: (snapshot) =>
		organizationBroadcast(snapshot.organizationId, {
			topic: REALTIME_TOPIC.SNAPSHOT_CREATED,
			data: { snapshotId: snapshot.id },
		}),
	updated: {
		state: (snapshot, previous) =>
			isSnapshotState(previous) && previous !== snapshot.state
				? organizationBroadcast(snapshot.organizationId, {
						topic: REALTIME_TOPIC.SNAPSHOT_STATE_UPDATED,
						data: {
							snapshotId: snapshot.id,
							oldState: previous,
							newState: snapshot.state,
						},
					})
				: null,
	},
	deleted: (snapshot) =>
		organizationBroadcast(snapshot.organizationId, {
			topic: REALTIME_TOPIC.SNAPSHOT_REMOVED,
			data: { snapshotId: snapshot.id },
		}),
});
