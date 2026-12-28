/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { AsyncLocalStorage } from 'node:async_hooks';

const scopedSignals = new AsyncLocalStorage<AbortSignal>();

export function runWithAbortSignal<Result>(
	signal: AbortSignal,
	work: () => Result
): Result {
	return scopedSignals.run(withScopedAbortSignal(signal), work);
}

export function scopedAbortSignal(): AbortSignal | undefined {
	return scopedSignals.getStore();
}

export function withScopedAbortSignal(signal: AbortSignal): AbortSignal {
	const scoped = scopedSignals.getStore();
	return scoped ? AbortSignal.any([scoped, signal]) : signal;
}
