/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { IconComponent } from '#lib/components/icons/icon-component.ts';

export const SidebarHintTone = {
	Count: 'count',
	Active: 'active',
	Error: 'error',
} as const;

export type SidebarHintTone =
	(typeof SidebarHintTone)[keyof typeof SidebarHintTone];

export interface SidebarHint {
	tone: SidebarHintTone;
	label: string;
	value?: number;
}

export interface SidebarPaneSubItem {
	id: string;
	label: string;
	href: string;
	active: boolean;
}

export interface SidebarPaneItem {
	id: string;
	label: string;
	icon: IconComponent;
	href: string;
	active: boolean;
	hint?: SidebarHint | undefined;
	subs?: readonly SidebarPaneSubItem[] | undefined;
	opensPane?: boolean;
}

export interface SidebarPaneGroup {
	id: string;
	label: string | null;
	items: readonly SidebarPaneItem[];
}

export interface SidebarPane {
	label: string;
	back: { label: string; href: string };
	groups: readonly SidebarPaneGroup[];
}

class SidebarPaneState {
	current = $state.raw<SidebarPane | null>(null);

	show(pane: SidebarPane): () => void {
		this.current = pane;
		return () => {
			if (this.current === pane) this.current = null;
		};
	}
}

export const sidebarPane = new SidebarPaneState();

export function useSidebarPane(pane: () => SidebarPane | null): void {
	$effect(() => {
		const current = pane();
		if (!current) return;
		return sidebarPane.show(current);
	});
}
