/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { watch } from 'runed';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import type { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';

export function openRowSheet<TRow>(
	panel: OpenRowParam<TRow>,
	open: (row: TRow) => Promise<unknown>
): void {
	let shownId: string | null = null;
	const ready = $derived(panel.row !== null);
	watch([() => panel.openId, () => ready], ([openId]) => {
		if (openId === null) {
			if (shownId !== null) modals.closeAll();
			return;
		}
		const { row } = panel;
		if (row === null || openId === shownId) return;
		shownId = openId;
		void open(row).then(() => {
			if (shownId === openId) shownId = null;
			if (panel.openId === openId) panel.close();
		});
	});
}
