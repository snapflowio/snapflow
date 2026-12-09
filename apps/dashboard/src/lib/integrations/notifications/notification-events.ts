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
	Sandbox,
	SandboxDesiredState,
	SandboxState,
	Snapshot,
	SnapshotState,
	Volume,
	VolumeState,
} from '@snapflow/api-client';
import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';

interface StateUpdate<State> {
	oldState: State;
	newState: State;
}

export interface NotificationServerEvents {
	[REALTIME_TOPIC.FUNDING_NOTICE]: () => void;
	[REALTIME_TOPIC.MACHINE_CREATED]: (machine: Machine) => void;
	[REALTIME_TOPIC.MACHINE_STATE_UPDATED]: (
		update: StateUpdate<MachineState> & { machine: Machine }
	) => void;
	[REALTIME_TOPIC.MACHINE_UNSCHEDULABLE_UPDATED]: (machine: Machine) => void;
	[REALTIME_TOPIC.SANDBOX_CREATED]: (sandbox: Sandbox) => void;
	[REALTIME_TOPIC.SANDBOX_DESIRED_STATE_UPDATED]: (update: {
		sandbox: Sandbox;
		oldDesiredState: SandboxDesiredState;
		newDesiredState: SandboxDesiredState;
	}) => void;
	[REALTIME_TOPIC.SANDBOX_PRICE_INCREASE_SCHEDULED]: (update: {
		sandbox: Sandbox;
	}) => void;
	[REALTIME_TOPIC.SANDBOX_STATE_UPDATED]: (
		update: StateUpdate<SandboxState> & { sandbox: Sandbox }
	) => void;
	[REALTIME_TOPIC.SNAPSHOT_CREATED]: (snapshot: Snapshot) => void;
	[REALTIME_TOPIC.SNAPSHOT_REMOVED]: (snapshot: Snapshot) => void;
	[REALTIME_TOPIC.SNAPSHOT_STATE_UPDATED]: (
		update: StateUpdate<SnapshotState> & { snapshot: Snapshot }
	) => void;
	[REALTIME_TOPIC.VOLUME_CREATED]: (volume: Volume) => void;
	[REALTIME_TOPIC.VOLUME_LAST_USED_AT_UPDATED]: (volume: Volume) => void;
	[REALTIME_TOPIC.VOLUME_STATE_UPDATED]: (
		update: StateUpdate<VolumeState> & { volume: Volume }
	) => void;
}

export type NotificationClientEvents = Record<string, never>;
