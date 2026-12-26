/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { confirm } from './confirm.ts';
import { ConfirmTone } from './confirm-options.ts';
import { ModalKind } from './modal-entry.svelte.ts';
import { modals } from './modal-stack.svelte.ts';

const DISCARD_CHANGES = {
	title: 'Discard changes?',
	text: 'What you entered here is lost.',
	confirmLabel: 'Discard changes',
	cancelLabel: 'Keep editing',
	tone: ConfirmTone.Danger,
} as const;

export function requestDismiss(): void {
	const top = modals.top;
	if (!(modals.shown && top) || top.locked) return;
	if (top.kind === ModalKind.Base && top.dirty) {
		void confirm(DISCARD_CHANGES).then((discard) => {
			if (discard) top.settle();
		});
		return;
	}
	top.settle();
}

export function requestOutsideDismiss(): void {
	const top = modals.top;
	if (!top?.closeOnOutside) return;
	if (top.kind === ModalKind.Takeover && modals.base !== null) return;
	requestDismiss();
}
