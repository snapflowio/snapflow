/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const COPY_SUFFIX = '-copy';
const FIRST_COPY_NUMBER = 2;

export function freeCopyName(name: string, taken: readonly string[]): string {
	const base = `${name}${COPY_SUFFIX}`;
	let candidate = base;
	let copyNumber = FIRST_COPY_NUMBER;
	while (taken.includes(candidate)) {
		candidate = `${base}-${copyNumber}`;
		copyNumber += 1;
	}
	return candidate;
}
