/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { WorkInterruptedError } from '../../exceptions/work-interrupted.exception';

const PROCESS_STOPPING_REASON = 'The process is shutting down';

const intake = new AbortController();
const interruption = new AbortController();
const activeWork = new Map<Promise<unknown>, string>();

export function processStopping(): boolean {
	return intake.signal.aborted;
}

export function processInterruptionSignal(): AbortSignal {
	return interruption.signal;
}

export function stopTakingProcessWork(): void {
	intake.abort(new WorkInterruptedError(PROCESS_STOPPING_REASON));
}

export function interruptProcessWork(): void {
	stopTakingProcessWork();
	interruption.abort(new WorkInterruptedError(PROCESS_STOPPING_REASON));
}

export function trackProcessWork<Result>(
	name: string,
	work: Promise<Result>
): Promise<Result> {
	const settled = work.then(
		() => undefined,
		() => undefined
	);
	activeWork.set(settled, name);
	void settled.then(() => activeWork.delete(settled));
	return work;
}

export function activeProcessWork(): string[] {
	return [...activeWork.values()].sort();
}

export async function processWorkSettled(): Promise<void> {
	while (activeWork.size > 0) {
		await Promise.all(activeWork.keys());
	}
}
