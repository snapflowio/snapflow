/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { scopedAbortSignal } from '../concurrency/abort-scope.util';

export interface KeysetPages<Row, Key> {
	limit: number;
	load(after: Key | null, limit: number): Promise<Row[]>;
	keyOf(row: Row): Key;
}

export async function* keysetPages<Row, Key>({
	limit,
	load,
	keyOf,
}: KeysetPages<Row, Key>): AsyncGenerator<Row[], void, undefined> {
	let after: Key | null = null;
	for (;;) {
		scopedAbortSignal()?.throwIfAborted();
		const rows: Row[] = await load(after, limit);
		const last = rows.at(-1);
		if (last === undefined) return;
		yield rows;
		if (rows.length < limit) return;
		after = keyOf(last);
	}
}

export async function* keysetRows<Row, Key>(
	pages: KeysetPages<Row, Key>
): AsyncGenerator<Row, void, undefined> {
	for await (const page of keysetPages(pages)) {
		for (const row of page) {
			scopedAbortSignal()?.throwIfAborted();
			yield row;
		}
	}
}
