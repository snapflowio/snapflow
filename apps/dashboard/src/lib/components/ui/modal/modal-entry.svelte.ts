/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Component, createContext } from 'svelte';
import { userErrorMessage } from '#lib/api/errors/api-error-details.ts';
import type { ToastInput } from '#lib/components/ui/toast/toast-model.ts';

export const ModalSize = {
	Sm: 'sm',
	Md: 'md',
	Lg: 'lg',
	Sheet: 'sheet',
	WideSheet: 'wide-sheet',
} as const;

export type ModalSize = (typeof ModalSize)[keyof typeof ModalSize];

const SHEET_SIZES: ReadonlySet<ModalSize> = new Set([
	ModalSize.Sheet,
	ModalSize.WideSheet,
]);

export function isSheetSize(size: ModalSize): boolean {
	return SHEET_SIZES.has(size);
}

declare const MODAL_RESULT: unique symbol;

export interface ModalResult<R> {
	readonly [MODAL_RESULT]?: R;
}

export type ModalContexts = ReadonlyMap<unknown, unknown>;

export const ModalKind = {
	Base: 'base',
	Takeover: 'takeover',
} as const;

export type ModalKind = (typeof ModalKind)[keyof typeof ModalKind];

export interface ModalOptions {
	size?: ModalSize;
	closeOnOutside?: boolean;
}

export interface ModalGuards {
	pending?: () => boolean;
	dirty?: () => boolean;
	dismissible?: () => boolean;
}

export interface ModalFailureSlot {
	fail: (input: ToastInput) => void;
}

type ModalRemover = (entry: ModalEntry, result: unknown) => void;

export interface ModalEntryInit {
	component: Component<Record<string, unknown>>;
	props: Record<string, unknown>;
	kind: ModalKind;
	options: ModalOptions;
	contexts: ModalContexts;
	resolve: (result: unknown) => void;
	remove: ModalRemover;
}

const DEFAULT_SIZE: ModalSize = ModalSize.Md;
const FAILURE_VARIANT = 'error';

export class ModalEntry implements ModalFailureSlot {
	readonly id = crypto.randomUUID();
	readonly component: Component<Record<string, unknown>>;
	readonly props: Record<string, unknown>;
	readonly kind: ModalKind;
	readonly size: ModalSize;
	readonly closeOnOutside: boolean;
	readonly contexts: ModalContexts;
	failure = $state.raw<ToastInput | null>(null);
	#running = $state(false);
	#guards: ModalGuards = {};
	#settled = false;
	readonly #resolve: (result: unknown) => void;
	readonly #remove: ModalRemover;

	constructor(init: ModalEntryInit) {
		this.component = init.component;
		this.props = init.props;
		this.kind = init.kind;
		this.size = init.options.size ?? DEFAULT_SIZE;
		this.closeOnOutside = init.options.closeOnOutside ?? false;
		this.contexts = init.contexts;
		this.#resolve = init.resolve;
		this.#remove = init.remove;
	}

	get pending(): boolean {
		return this.#running || (this.#guards.pending?.() ?? false);
	}

	get locked(): boolean {
		return this.pending || !(this.#guards.dismissible?.() ?? true);
	}

	get dirty(): boolean {
		return this.#guards.dirty?.() ?? false;
	}

	get settled(): boolean {
		return this.#settled;
	}

	guard = (guards: ModalGuards): void => {
		this.#guards = guards;
	};

	fail = (input: ToastInput): void => {
		this.failure = input;
	};

	clearFailure = (): void => {
		this.failure = null;
	};

	run = async <T>(
		task: () => Promise<T>,
		failure: string | null
	): Promise<T | undefined> => {
		if (this.#running) return undefined;
		this.#running = true;
		this.failure = null;
		try {
			return await task();
		} catch (error) {
			if (this.failure === null && failure !== null) {
				this.fail({
					message: failure,
					description: userErrorMessage(error),
					variant: FAILURE_VARIANT,
				});
			}
			return undefined;
		} finally {
			this.#running = false;
		}
	};

	settle = (result?: unknown): void => {
		this.#remove(this, result);
	};

	resolve(result: unknown): void {
		if (this.#settled) return;
		this.#settled = true;
		this.#resolve(result);
	}
}

const [getModalEntry, setModalEntry, hasModalEntry] =
	createContext<ModalEntry>();

export { setModalEntry };

export type ModalHandle<R> = Omit<ModalEntry, 'settle'> & {
	settle: (result?: R) => void;
};

export function useModal<R = never>(): ModalHandle<R> {
	return getModalEntry();
}

export function findModalEntry(): ModalEntry | null {
	return hasModalEntry() ? getModalEntry() : null;
}
