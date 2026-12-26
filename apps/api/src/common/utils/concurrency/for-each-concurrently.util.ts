/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export async function forEachConcurrently<Item>(
	items: readonly Item[],
	concurrency: number,
	operation: (item: Item) => Promise<void>
): Promise<void> {
	const remaining = items.values();
	const work = async () => {
		for (const item of remaining) await operation(item);
	};
	const results = await Promise.allSettled(
		Array.from({ length: Math.min(concurrency, items.length) }, work)
	);
	const failure = results.find(({ status }) => status === 'rejected');
	if (failure?.status === 'rejected') throw failure.reason;
}
