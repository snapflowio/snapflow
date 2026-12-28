/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Snippet } from 'svelte';
import type { PageBack } from '#lib/components/page/page-layout.ts';

export interface ResourceWorkspacePage {
	label: string;
	description: string;
	back?: PageBack;
	actions?: Snippet;
}

class ResourceWorkspacePageState {
	current = $state.raw<ResourceWorkspacePage | null>(null);

	show(page: ResourceWorkspacePage): () => void {
		this.current = page;
		return () => {
			if (this.current === page) this.current = null;
		};
	}
}

export const resourceWorkspacePage = new ResourceWorkspacePageState();

export function useResourceWorkspacePage(
	page: () => ResourceWorkspacePage
): void {
	$effect(() => resourceWorkspacePage.show(page()));
}
