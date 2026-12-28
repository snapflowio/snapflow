/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { tick } from 'svelte';
import { focusMainContent } from '#lib/components/layouts/main-content.ts';

const CHECKED_RADIO_SELECTOR = '[role="radio"][aria-checked="true"]';

export async function recoverFocus(
	target?: () => HTMLElement | null | undefined
): Promise<void> {
	await tick();
	if (document.activeElement !== document.body) return;
	const element = target?.();
	if (element) element.focus();
	else focusMainContent();
}

export function checkedRadioIn(
	container: HTMLElement | null
): HTMLElement | null | undefined {
	return container?.querySelector<HTMLElement>(CHECKED_RADIO_SELECTOR);
}
