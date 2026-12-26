/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const COPY_LABEL = 'copy';

export function freeCopyName(name: string, taken: ReadonlySet<string>): string {
	let candidate = `${name} (${COPY_LABEL})`;
	for (let copy = 2; taken.has(candidate); copy += 1) {
		candidate = `${name} (${COPY_LABEL} ${copy})`;
	}
	return candidate;
}
