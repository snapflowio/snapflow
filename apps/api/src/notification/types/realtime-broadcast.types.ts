/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { RealtimeBroadcastData } from '@snapflow/schemas/notification/types/realtime-broadcast.types';
import type { FundingNotice } from '../../billing/events/funding-notice.event';
import type { SnapshotState } from '../../snapshot/enums/snapshot-state.enum';
import type { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import type { WorkloadState } from '../../workload/enums/workload-state.enum';
import type { REALTIME_BROADCAST_OUTBOX_TOPIC } from '../constants/realtime-outbox.constants';

type BroadcastData = RealtimeBroadcastData<{
	sandboxState: WorkloadState;
	sandboxDesiredState: WorkloadDesiredState;
	snapshotState: SnapshotState;
	fundingNotice: FundingNotice;
}>;

export type RealtimeBroadcast = {
	[Topic in keyof BroadcastData]: {
		topic: Topic;
		data: BroadcastData[Topic];
	};
}[keyof BroadcastData];

export interface RealtimeBroadcastOutboxPayload {
	topic: typeof REALTIME_BROADCAST_OUTBOX_TOPIC;
	organizationId: string;
	broadcast: RealtimeBroadcast;
}
