/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	Machine,
	MachineState,
	SnapshotState,
	VolumeState,
	WorkloadDesiredState,
	WorkloadState,
} from '@snapflow/api-client';
import type { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import type {
	RealtimeBroadcastData,
	StateChange,
} from '@snapflow/schemas/notification/types/realtime-broadcast.types';

interface VolumeReference {
	volumeId: string;
}

type BroadcastData = RealtimeBroadcastData<{
	sandboxState: WorkloadState;
	sandboxDesiredState: WorkloadDesiredState;
	snapshotState: SnapshotState;
	fundingNotice: object;
}>;

type BroadcastEvents = {
	[Topic in keyof BroadcastData]: (data: BroadcastData[Topic]) => void;
};

export interface NotificationServerEvents extends BroadcastEvents {
	[REALTIME_TOPIC.MACHINE_CREATED]: (machine: Machine) => void;
	[REALTIME_TOPIC.MACHINE_STATE_UPDATED]: (
		update: StateChange<MachineState> & { machine: Machine }
	) => void;
	[REALTIME_TOPIC.MACHINE_UNSCHEDULABLE_UPDATED]: (machine: Machine) => void;
	[REALTIME_TOPIC.VOLUME_CREATED]: (volume: VolumeReference) => void;
	[REALTIME_TOPIC.VOLUME_LAST_USED_AT_UPDATED]: (
		volume: VolumeReference
	) => void;
	[REALTIME_TOPIC.VOLUME_STATE_UPDATED]: (
		update: StateChange<VolumeState> & VolumeReference
	) => void;
}

export type NotificationClientEvents = Record<string, never>;
