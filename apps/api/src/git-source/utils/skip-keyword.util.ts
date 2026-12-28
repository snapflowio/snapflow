/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const SKIP_KEYWORDS = [
	'[skip ci]',
	'[ci skip]',
	'[no ci]',
	'[skip cd]',
	'[cd skip]',
	'[skip actions]',
	'[actions skip]',
] as const;

export function asksToSkip(message: string): boolean {
	const text = message.toLowerCase();
	return SKIP_KEYWORDS.some((keyword) => text.includes(keyword));
}
