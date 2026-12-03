/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { scroll } from 'motion';

export const ScrollProgressMode = {
	Traverse: 'traverse',
	Pinned: 'pinned',
} as const;

export type ScrollProgressMode =
	(typeof ScrollProgressMode)[keyof typeof ScrollProgressMode];

const SCROLL_OFFSETS = {
	[ScrollProgressMode.Traverse]: ['start end', 'end start'],
	[ScrollProgressMode.Pinned]: ['start start', 'end end'],
} as const;

export function observeScrollProgress(
	target: Element,
	mode: ScrollProgressMode = ScrollProgressMode.Traverse,
	onProgress?: (progress: number) => void
) {
	let progress = 0;
	const stop = scroll(
		(next: number) => {
			progress = next;
			onProgress?.(next);
		},
		{ target, offset: [...SCROLL_OFFSETS[mode]] }
	);
	return { current: () => progress, dispose: stop };
}
