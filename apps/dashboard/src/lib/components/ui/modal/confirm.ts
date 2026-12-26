/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Component, Snippet } from 'svelte';
import { ACKNOWLEDGE_FRICTION, ConfirmTone } from './confirm-options.ts';
import ConfirmView from './confirm-view.svelte';
import { ModalSize } from './modal-entry.svelte.ts';
import { type FlowProps, modals } from './modal-stack.svelte.ts';

type ConfirmTextSegment =
	| string
	| { text: string; bold?: boolean; error?: boolean }
	| false
	| null
	| undefined;

export type ConfirmText = string | readonly ConfirmTextSegment[];

export { ACKNOWLEDGE_FRICTION, ConfirmTone };

export type ConfirmFriction =
	| typeof ACKNOWLEDGE_FRICTION
	| { typeName: string };

type DetailsComponent = Component<never>;

export interface ConfirmDetails {
	readonly component: DetailsComponent;
	readonly props: object;
}

export function confirmDetails<C extends DetailsComponent>(
	component: C,
	props: FlowProps<C>
): ConfirmDetails {
	return { component, props };
}

export interface ConfirmOptions {
	title: string;
	text?: ConfirmText;
	details?: Snippet | ConfirmDetails;
	confirmLabel: string;
	cancelLabel?: string;
	tone?: ConfirmTone;
	friction?: ConfirmFriction;
	disabledReason?: () => string | null | undefined;
	action?: () => Promise<unknown>;
	failure?: string | null;
}

export type ConfirmCopy = Pick<
	ConfirmOptions,
	'title' | 'text' | 'confirmLabel'
>;

const CONFIRM_OPTIONS = {
	size: ModalSize.Sm,
	closeOnOutside: true,
} as const;

export function confirm(options: ConfirmOptions): Promise<boolean> {
	return modals
		.interrupt(ConfirmView, { options }, CONFIRM_OPTIONS)
		.then((confirmed) => confirmed === true);
}
