/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { setTimeout as sleep } from 'node:timers/promises';
import {
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import type { DeploymentStepContext } from '../../deployment/types/deployment-handler.types';
import { ENVIRONMENT_ERRORS } from '../../environment/exceptions/environment-rule.exception';
import {
	PLACEMENT_ROOM_LOG,
	PLACEMENT_ROOM_WAIT_POLL_MILLISECONDS,
} from '../constants/placement.constants';
import { isCapacityError, isMachineOfflineError } from './capacity-error.util';

export interface RoomWaitRequest<T> {
	reserve: () => Promise<T>;
	noRoom: (error: unknown) => unknown;
	minutes: number;
	isFull?: (error: unknown) => boolean;
}

interface RoomWait {
	message: string;
	expired: () => unknown;
}

function roomWait<T>(
	error: unknown,
	{ noRoom, minutes, isFull }: RoomWaitRequest<T>
): RoomWait | null {
	if (isCapacityError(error) || isFull?.(error)) {
		return {
			message: PLACEMENT_ROOM_LOG.waitingForRoom(minutes),
			expired: () => noRoom(error),
		};
	}
	return isMachineOfflineError(error)
		? {
				message: PLACEMENT_ROOM_LOG.waitingForMachine(minutes),
				expired: ENVIRONMENT_ERRORS.machineUnavailable,
			}
		: null;
}

export async function waitForRoom<T>(
	{ signal, log }: Pick<DeploymentStepContext, 'signal' | 'log'>,
	request: RoomWaitRequest<T>
): Promise<T> {
	const deadline =
		Date.now() + request.minutes * SECONDS_PER_MINUTE * MILLISECONDS_PER_SECOND;
	let announced: string | null = null;
	for (;;) {
		try {
			return await request.reserve();
		} catch (error) {
			const wait = roomWait(error, request);
			if (!wait) throw error;
			if (Date.now() >= deadline) throw wait.expired();
			if (announced !== wait.message) await log([wait.message]);
			announced = wait.message;
		}
		await sleep(PLACEMENT_ROOM_WAIT_POLL_MILLISECONDS, undefined, { signal });
	}
}
