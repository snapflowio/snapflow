/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Attachment } from 'svelte/attachments';

const FOCUSABLE_SELECTOR =
	':is(button, input, select, textarea):not(:disabled), a[href], [tabindex="0"]';

export const keyboardScroll: Attachment<HTMLElement> = (element) => {
	const update = (): void => {
		const overflows =
			element.scrollHeight > element.clientHeight ||
			element.scrollWidth > element.clientWidth;
		if (overflows && !element.querySelector(FOCUSABLE_SELECTOR)) {
			element.tabIndex = 0;
		} else {
			element.removeAttribute('tabindex');
		}
	};
	const observer = new ResizeObserver(update);
	const observeChildren = (): void => {
		observer.disconnect();
		observer.observe(element);
		for (const child of element.children) observer.observe(child);
	};
	const children = new MutationObserver(observeChildren);
	children.observe(element, { childList: true });
	observeChildren();
	return () => {
		children.disconnect();
		observer.disconnect();
	};
};
