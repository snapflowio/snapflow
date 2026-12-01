/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const BULK_CONCURRENCY = 4;

export interface SettledFailure<T> {
	error: unknown;
	item: T;
}

export interface SettledEach<T> {
	failed: readonly SettledFailure<T>[];
	succeeded: readonly T[];
}

export interface SettleEachOptions {
	concurrency?: number;
	onSettled?: (completed: number) => void;
}

export async function settleEach<T>(
	items: readonly T[],
	run: (item: T) => Promise<unknown>,
	{ concurrency = BULK_CONCURRENCY, onSettled }: SettleEachOptions = {}
): Promise<SettledEach<T>> {
	const succeeded: T[] = [];
	const failed: SettledFailure<T>[] = [];
	const queue = items.values();
	const worker = async (): Promise<void> => {
		for (const item of queue) {
			try {
				await run(item);
				succeeded.push(item);
			} catch (error) {
				failed.push({ error, item });
			}
			onSettled?.(succeeded.length + failed.length);
		}
	};
	await Promise.all(
		Array.from({ length: Math.min(concurrency, items.length) }, worker)
	);
	return { failed, succeeded };
}
