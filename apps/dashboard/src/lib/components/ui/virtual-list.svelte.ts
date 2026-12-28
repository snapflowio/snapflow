/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	createVirtualizer,
	type ScrollToOptions,
	type VirtualItem,
} from '@tanstack/svelte-virtual';
import { untrack } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import { fromStore } from 'svelte/store';

export interface VirtualListOptions {
	count: number;
	estimateSize: (index: number) => number;
	getItemKey?: (index: number) => VirtualItem['key'];
	overscan: number;
	scrollElement: HTMLElement | null;
}

export class VirtualList {
	readonly #virtualizer;

	constructor(options: () => VirtualListOptions) {
		const count = $derived(options().count);
		const estimateSize = $derived(options().estimateSize);
		const getItemKey = $derived(options().getItemKey);
		const overscan = $derived(options().overscan);
		const scrollElement = $derived(options().scrollElement);
		const virtualizerOptions = () => {
			const element = scrollElement;
			return {
				count,
				estimateSize,
				getItemKey,
				overscan,
				getScrollElement: () => element,
			};
		};
		this.#virtualizer = fromStore(
			createVirtualizer<HTMLElement, HTMLElement>({
				get count() {
					return count;
				},
				get estimateSize() {
					return estimateSize;
				},
				get getItemKey() {
					return getItemKey;
				},
				get overscan() {
					return overscan;
				},
				getScrollElement: () => scrollElement,
			})
		);
		$effect(() => {
			const next = virtualizerOptions();
			untrack(() => this.#virtualizer.current.setOptions(next));
		});
	}

	get items(): VirtualItem[] {
		return this.#virtualizer.current.getVirtualItems();
	}

	get totalSize(): number {
		return this.#virtualizer.current.getTotalSize();
	}

	measure: Attachment<HTMLElement> = (node) => {
		untrack(() => this.#virtualizer.current.measureElement(node));
	};

	scrollToIndex = (index: number, options?: ScrollToOptions): void => {
		this.#virtualizer.current.scrollToIndex(index, options);
	};
}
