/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Snippet } from 'svelte';

export interface DashboardAsideItem {
	label: string;
	content: Snippet;
	width?: number;
}

class DashboardAsideState {
	current = $state.raw<DashboardAsideItem | null>(null);

	show(item: DashboardAsideItem): () => void {
		this.current = item;
		return () => {
			if (this.current === item) this.current = null;
		};
	}
}

export const dashboardAside = new DashboardAsideState();

export function useDashboardAside(item: () => DashboardAsideItem | null): void {
	$effect(() => {
		const current = item();
		if (!current) return;
		return dashboardAside.show(current);
	});
}
