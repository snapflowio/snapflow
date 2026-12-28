/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { lstat, opendir } from 'node:fs/promises';
import { join } from 'node:path';

const FILE_GONE = 'ENOENT';

export async function directoryExceeds(
	directory: string,
	maximumBytes: number
): Promise<boolean> {
	let size = 0;
	const pending = [directory];
	for (let path = pending.pop(); path; path = pending.pop()) {
		for await (const entry of await openIfPresent(path)) {
			const child = join(path, entry.name);
			if (entry.isDirectory()) pending.push(child);
			else if (entry.isFile()) size += await fileSize(child);
			if (size > maximumBytes) return true;
		}
	}
	return false;
}

function openIfPresent(path: string) {
	return unlessGone(opendir(path), []);
}

async function fileSize(path: string): Promise<number> {
	const { size } = await unlessGone(lstat(path), { size: 0 });
	return size;
}

async function unlessGone<Found, Missing>(
	read: Promise<Found>,
	missing: Missing
): Promise<Found | Missing> {
	try {
		return await read;
	} catch (error) {
		if (error instanceof Error && 'code' in error && error.code === FILE_GONE) {
			return missing;
		}
		throw error;
	}
}
