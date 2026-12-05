/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
	SnapflowTimeoutError,
	SnapflowValidationError,
} from '../errors/snapflow-error.js';
import { type StallGuard, stallGuard } from './async.js';

export const MILLISECONDS_PER_SECOND = 1000;
export const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
export const MILLISECONDS_PER_MINUTE =
	SECONDS_PER_MINUTE * MILLISECONDS_PER_SECOND;
export const MILLISECONDS_PER_HOUR = MINUTES_PER_HOUR * MILLISECONDS_PER_MINUTE;

export const DEFAULT_SANDBOX_TIMEOUT_SECONDS = 60;

export const NO_TIMEOUT_SECONDS = 0;

const MINIMUM_REMAINING_TIMEOUT_SECONDS = 0.001;

const MAX_TIMER_MILLISECONDS = 2_147_483_647;

export function toMilliseconds(seconds: number): number {
	return Math.round(seconds * MILLISECONDS_PER_SECOND);
}

const MAX_TIMEOUT_SECONDS = Math.floor(
	MAX_TIMER_MILLISECONDS / MILLISECONDS_PER_SECOND
);

export function assertNonNegativeTimeout(timeout: number): void {
	if (
		!Number.isFinite(timeout) ||
		timeout < 0 ||
		timeout > MAX_TIMEOUT_SECONDS
	) {
		throw new SnapflowValidationError(
			`Timeout must be between 0 and ${MAX_TIMEOUT_SECONDS} seconds; use ${NO_TIMEOUT_SECONDS} for no limit`
		);
	}
}

const FILE_TRANSFER_STALL_MINUTES = 2;
const FILE_TRANSFER_STALL_MILLISECONDS =
	FILE_TRANSFER_STALL_MINUTES * MILLISECONDS_PER_MINUTE;

export function fileTransferStallGuard(): StallGuard {
	return stallGuard(
		FILE_TRANSFER_STALL_MILLISECONDS,
		() =>
			new SnapflowTimeoutError(
				`File transfer stalled: no data moved for ${FILE_TRANSFER_STALL_MINUTES} minutes`
			)
	);
}

export function stalledOr(stall: StallGuard, error: unknown): unknown {
	return stall.signal.aborted ? stall.signal.reason : error;
}

export class Deadline {
	private constructor(private readonly expiresAt: number | undefined) {}

	static after(timeoutSeconds: number): Deadline {
		return new Deadline(
			timeoutSeconds === NO_TIMEOUT_SECONDS
				? undefined
				: Date.now() + toMilliseconds(timeoutSeconds)
		);
	}

	remainingMilliseconds(): number | undefined {
		return this.expiresAt === undefined
			? undefined
			: Math.max(0, this.expiresAt - Date.now());
	}

	remainingSeconds(): number | undefined {
		const remaining = this.remainingMilliseconds();
		return remaining === undefined
			? undefined
			: remaining / MILLISECONDS_PER_SECOND;
	}

	remainingTimeoutSeconds(): number {
		const remaining = this.remainingSeconds();
		return remaining === undefined
			? NO_TIMEOUT_SECONDS
			: Math.max(MINIMUM_REMAINING_TIMEOUT_SECONDS, remaining);
	}

	isExpired(): boolean {
		return this.remainingMilliseconds() === 0;
	}
}
