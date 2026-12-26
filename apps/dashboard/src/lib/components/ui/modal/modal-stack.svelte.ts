/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Component, getAllContexts, onDestroy } from 'svelte';
import {
	isSheetSize,
	type ModalContexts,
	ModalEntry,
	type ModalFailureSlot,
	ModalKind,
	type ModalOptions,
	type ModalResult,
	ModalSize,
} from './modal-entry.svelte.ts';

const NO_OPTIONS: ModalOptions = {};
const NO_CONTEXTS: ModalContexts = new Map();

type FlowComponent = Component<never>;

export type FlowProps<C extends FlowComponent> =
	C extends Component<infer P> ? P : never;

export type ModalResultOf<C extends FlowComponent> =
	FlowProps<C> extends ModalResult<infer R> ? R : unknown;

export interface ModalView {
	readonly entries: readonly ModalEntry[];
	readonly top: ModalEntry | null;
}

class ModalStack {
	base = $state.raw<ModalEntry | null>(null);
	takeovers = $state.raw<readonly ModalEntry[]>([]);
	shown = $state(false);
	readonly #queue: ModalEntry[] = [];
	readonly #scopes: ModalContexts[] = [];
	#painted: ModalView | null = null;
	#exiting = $state.raw<ModalView | null>(null);
	readonly takeover = $derived(this.takeovers.at(-1) ?? null);
	readonly top = $derived(this.takeover ?? this.base);
	readonly entries = $derived(
		this.base ? [this.base, ...this.takeovers] : this.takeovers
	);
	readonly sheet = $derived(this.base !== null && isSheetSize(this.base.size));
	readonly size = $derived(this.base?.size ?? ModalSize.Sm);
	readonly view = $derived<ModalView>(
		this.#exiting ?? { entries: this.entries, top: this.top }
	);

	open = <C extends FlowComponent>(
		component: C,
		props: FlowProps<C>,
		options: ModalOptions = NO_OPTIONS
	): Promise<ModalResultOf<C> | undefined> => {
		if (this.shown && this.top !== null) {
			if (import.meta.env.DEV) {
				// biome-ignore lint/suspicious/noConsole: dev-only warning for a misuse of the modal stack
				console.warn(
					`modals.open(${component.name}) replaced the open surface. Use a step or a takeover instead.`
				);
			}
			this.#settleAll();
		}
		this.#clearStale();
		const { entry, promise } = this.#create<ModalResultOf<C>>(
			component,
			props,
			ModalKind.Base,
			options
		);
		this.base = entry;
		this.shown = true;
		return promise;
	};

	interrupt = <C extends FlowComponent>(
		component: C,
		props: FlowProps<C>,
		options: ModalOptions = NO_OPTIONS
	): Promise<ModalResultOf<C> | undefined> => {
		this.#clearStale();
		const { entry, promise } = this.#create<ModalResultOf<C>>(
			component,
			props,
			ModalKind.Takeover,
			options
		);
		if (this.takeover === null || this.takeover.pending) {
			this.takeovers = [...this.takeovers, entry];
			this.shown = true;
		} else {
			this.#queue.push(entry);
		}
		return promise;
	};

	provide = (contexts: ModalContexts): (() => void) => {
		this.#scopes.push(contexts);
		return () => {
			const index = this.#scopes.indexOf(contexts);
			if (index !== -1) this.#scopes.splice(index, 1);
		};
	};

	failureTarget = (): ModalFailureSlot | null =>
		this.shown
			? (this.entries.findLast((entry) => entry.pending) ?? null)
			: null;

	closeAll = (): void => {
		if (!this.shown || this.top?.locked) return;
		this.#resolveTakeovers();
		this.base?.resolve(undefined);
		this.#hide();
	};

	closed = (): void => {
		if (this.shown) return;
		this.#reset();
	};

	#create<R>(
		component: FlowComponent,
		props: object,
		kind: ModalKind,
		options: ModalOptions
	): { entry: ModalEntry; promise: Promise<R | undefined> } {
		const { promise, resolve } = Promise.withResolvers<R | undefined>();
		const scope = this.#scopes.at(-1);
		const entry = new ModalEntry({
			component: component as unknown as Component<Record<string, unknown>>,
			props: props as Record<string, unknown>,
			kind,
			options,
			contexts: scope ? new Map(scope) : NO_CONTEXTS,
			resolve: (result) => resolve(result as R | undefined),
			remove: this.#remove,
		});
		return { entry, promise };
	}

	#remove = (entry: ModalEntry, result: unknown): void => {
		if (entry.settled) return;
		entry.resolve(result);
		const queued = this.#queue.indexOf(entry);
		if (queued !== -1) {
			this.#queue.splice(queued, 1);
			return;
		}
		if (this.takeovers.includes(entry)) {
			this.#removeTakeover(entry);
			return;
		}
		if (entry !== this.base) return;
		this.#resolveTakeovers();
		this.#hide();
		this.takeovers = [];
	};

	#removeTakeover(entry: ModalEntry): void {
		const remaining = this.takeovers.filter((takeover) => takeover !== entry);
		const next = remaining.length === 0 ? this.#queue.shift() : undefined;
		if (next) {
			this.takeovers = [next];
			return;
		}
		if (remaining.length > 0 || this.base !== null) {
			if (remaining.length === 0) this.#holdPaintedView();
			this.takeovers = remaining;
			if (remaining.length === 0) this.base?.clearFailure();
			return;
		}
		this.#hide();
	}

	#hide(): void {
		this.#exiting = this.#painted ?? { entries: this.entries, top: this.top };
		this.shown = false;
	}

	#holdPaintedView(): void {
		if (this.#painted !== null) return;
		this.#painted = { entries: this.entries, top: this.top };
		requestAnimationFrame(() => {
			this.#painted = null;
		});
	}

	#reset(): void {
		this.base = null;
		this.takeovers = [];
		this.#exiting = null;
		this.#painted = null;
	}

	#resolveTakeovers(): void {
		for (const pending of this.#queue.splice(0)) pending.resolve(undefined);
		for (const takeover of this.takeovers) takeover.resolve(undefined);
	}

	#settleAll(): void {
		this.#resolveTakeovers();
		this.base?.resolve(undefined);
		this.takeovers = [];
		this.base = null;
	}

	#clearStale(): void {
		if (this.shown) return;
		this.#reset();
	}
}

export const modals = new ModalStack();

export function provideModalContext(): void {
	onDestroy(modals.provide(getAllContexts()));
}
