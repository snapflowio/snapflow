/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { useMutationObserver, useResizeObserver } from 'runed';
import type { Attachment } from 'svelte/attachments';
import { on } from 'svelte/events';

const EDGE_TOLERANCE_PX = 1;

const EDGE_ATTRIBUTES = {
	top: 'data-scroll-fade-top',
	bottom: 'data-scroll-fade-bottom',
	left: 'data-scroll-fade-left',
	right: 'data-scroll-fade-right',
} as const;

type ScrollEdge = keyof typeof EDGE_ATTRIBUTES;

const SCROLL_EDGES = Object.keys(EDGE_ATTRIBUTES) as ScrollEdge[];

function hiddenScrollEdges(element: HTMLElement): Record<ScrollEdge, boolean> {
	const maxTop = element.scrollHeight - element.clientHeight;
	const maxLeft = element.scrollWidth - element.clientWidth;
	return {
		top: element.scrollTop > EDGE_TOLERANCE_PX,
		bottom: maxTop - element.scrollTop > EDGE_TOLERANCE_PX,
		left: element.scrollLeft > EDGE_TOLERANCE_PX,
		right: maxLeft - element.scrollLeft > EDGE_TOLERANCE_PX,
	};
}

function applyScrollEdges(element: HTMLElement): void {
	const edges = hiddenScrollEdges(element);
	for (const edge of SCROLL_EDGES) {
		const attribute = EDGE_ATTRIBUTES[edge];
		if (element.hasAttribute(attribute) !== edges[edge]) {
			element.toggleAttribute(attribute, edges[edge]);
		}
	}
}

export const scrollEdges: Attachment<HTMLElement> = (element) => {
	let frame: number | null = null;
	const schedule = () => {
		if (frame !== null) return;
		frame = requestAnimationFrame(() => {
			frame = null;
			applyScrollEdges(element);
		});
	};
	useResizeObserver(() => element, schedule);
	useMutationObserver(() => element, schedule, {
		childList: true,
		subtree: true,
	});
	const removeScrollListener = on(element, 'scroll', schedule, {
		passive: true,
	});
	applyScrollEdges(element);
	return () => {
		removeScrollListener();
		if (frame !== null) cancelAnimationFrame(frame);
	};
};
