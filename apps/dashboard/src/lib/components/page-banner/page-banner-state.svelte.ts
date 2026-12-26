/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SvelteMap } from 'svelte/reactivity';
import type { NoticeTone } from '#lib/components/ui/notice-tone.ts';

export const PageBannerKind = {
	Impersonation: 'impersonation',
	Suspension: 'suspension',
	Offline: 'offline',
	Attention: 'attention',
	LegalChange: 'legal-change',
} as const;

export type PageBannerKind =
	(typeof PageBannerKind)[keyof typeof PageBannerKind];

const PRIORITY: readonly PageBannerKind[] = [
	PageBannerKind.Impersonation,
	PageBannerKind.Suspension,
	PageBannerKind.Offline,
	PageBannerKind.Attention,
	PageBannerKind.LegalChange,
];

export type PageBannerAction =
	| { label: string; href: string }
	| {
			label: string;
			onSelect: () => void;
			disabled?: boolean;
			loading?: boolean;
	  };

export interface PageBannerCountdown {
	endsAt: number;
	suffix: string;
}

export interface PageBannerItem {
	kind: PageBannerKind;
	tone: NoticeTone;
	message: string;
	description?: string;
	countdown?: PageBannerCountdown;
	action?: PageBannerAction;
	more?: number;
	urgent?: boolean;
}

class PageBannerState {
	readonly #items = new SvelteMap<PageBannerKind, PageBannerItem>();

	readonly current: PageBannerItem | undefined = $derived(
		PRIORITY.map((kind) => this.#items.get(kind)).find(
			(item) => item !== undefined
		)
	);

	readonly moreCount: number = $derived(
		this.current === undefined
			? 0
			: [...this.#items.values()].reduce(
					(total, item) => total + 1 + (item.more ?? 0),
					0
				) - 1
	);

	show(item: PageBannerItem): () => void {
		this.#items.set(item.kind, item);
		return () => {
			if (this.#items.get(item.kind) === item) this.#items.delete(item.kind);
		};
	}
}

export const pageBanner = new PageBannerState();

export function usePageBanner(item: () => PageBannerItem | null): void {
	$effect(() => {
		const current = item();
		if (!current) return;
		return pageBanner.show(current);
	});
}
