/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const PLACEMENT_GPU_MEMORY_GIB = {
	MINIMUM: 1,
	MAXIMUM: 1_024,
} as const;

export const PLACEMENT_ROOM_WAIT_POLL_MILLISECONDS = 2_000;

export const PLACEMENT_ROOM_LOG = {
	waitingForRoom: (minutes: number) =>
		`The machine is full right now. The deployment continues as soon as there is room, for up to ${minutes} minutes`,
	waitingForMachine: (minutes: number) =>
		`The machine is offline right now. The deployment continues as soon as it is back, for up to ${minutes} minutes`,
} as const;
