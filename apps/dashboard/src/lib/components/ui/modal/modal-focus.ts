/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { focusFirstTextInputIn } from './auto-focus.ts';

const FOCUS_TARGET_SELECTOR =
	'[data-modal-focus] :is(button, a):not(:disabled, [aria-disabled="true"])';
const TEXT_INPUT_FOCUS_QUERY = '(min-width: 50rem)';
const PROGRAMMATIC_FOCUS: FocusOptions = { focusVisible: false };

export const PRIMARY_ACTION_SELECTOR =
	'[data-modal-active] [data-modal-primary] :is(button, a):not(:disabled, [aria-disabled="true"])';

export function focusModalContent(container: HTMLElement): void {
	if (
		window.matchMedia(TEXT_INPUT_FOCUS_QUERY).matches &&
		focusFirstTextInputIn(container)
	) {
		return;
	}
	const target =
		container.querySelector<HTMLElement>(FOCUS_TARGET_SELECTOR) ?? container;
	target.focus(PROGRAMMATIC_FOCUS);
}

export function focusStepContent(container: HTMLElement): void {
	if (
		window.matchMedia(TEXT_INPUT_FOCUS_QUERY).matches &&
		focusFirstTextInputIn(container)
	) {
		return;
	}
	container.focus(PROGRAMMATIC_FOCUS);
}
