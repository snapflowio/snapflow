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
	MILLISECONDS_PER_MINUTE,
	MILLISECONDS_PER_SECOND,
} from '@snapflow/schemas/common/constants/time.constants';
import {
	SnapflowTimeoutError,
	SnapflowValidationError,
	TIMEOUT_ERROR_NAME,
} from '../errors/snapflow-error';
import { type StallGuard, stallGuard } from './async';

export const DEFAULT_SANDBOX_TIMEOUT_SECONDS = 60;

export const NO_TIMEOUT_SECONDS = 0;

const MINIMUM_REMAINING_TIMEOUT_SECONDS = 0.001;

const DEADLINE_PASSED_MESSAGE = 'The deadline has passed';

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

	signal(callerSignal?: AbortSignal): AbortSignal | undefined {
		const remaining = this.remainingMilliseconds();
		if (remaining === undefined) return callerSignal;
		const expiry =
			remaining === 0
				? AbortSignal.abort(
						new DOMException(DEADLINE_PASSED_MESSAGE, TIMEOUT_ERROR_NAME)
					)
				: AbortSignal.timeout(remaining);
		return callerSignal ? AbortSignal.any([callerSignal, expiry]) : expiry;
	}

	isExpired(): boolean {
		return this.remainingMilliseconds() === 0;
	}
}
