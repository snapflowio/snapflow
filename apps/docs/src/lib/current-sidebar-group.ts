/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

type SidebarEntry =
	| { type: 'link'; isCurrent: boolean }
	| { type: 'group'; label: string; entries: SidebarEntry[] };

function containsCurrent(entries: readonly SidebarEntry[]): boolean {
	return entries.some((entry) =>
		entry.type === 'link' ? entry.isCurrent : containsCurrent(entry.entries)
	);
}

export function currentSidebarGroup(
	sidebar: readonly SidebarEntry[]
): string | undefined {
	for (const entry of sidebar) {
		if (entry.type === 'group' && containsCurrent(entry.entries)) {
			return entry.label;
		}
	}
	return undefined;
}
