/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { findModalEntry } from './modal-entry.svelte.ts';

export const StepDirection = {
	Forward: 1,
	Backward: -1,
} as const;

export type StepDirection = (typeof StepDirection)[keyof typeof StepDirection];

export class ModalSteps<S extends string> {
	current = $state<S>() as S;
	direction = $state<StepDirection>(StepDirection.Forward);
	#history = $state.raw<readonly S[]>([]);
	readonly #entry = findModalEntry();
	readonly canGoBack = $derived(this.#history.length > 0);

	constructor(initial: S) {
		this.current = initial;
	}

	go = (step: S): void => {
		if (step === this.current) return;
		this.#history = [...this.#history, this.current];
		this.current = step;
		this.direction = StepDirection.Forward;
		this.#entry?.clearFailure();
	};

	back = (): void => {
		this.#rewind(this.#history.length - 1);
		this.#entry?.clearFailure();
	};

	backTo = (step: S): void => {
		this.#rewind(this.#history.lastIndexOf(step));
	};

	#rewind(index: number): void {
		const previous = this.#history[index];
		if (previous === undefined) return;
		this.#history = this.#history.slice(0, index);
		this.current = previous;
		this.direction = StepDirection.Backward;
	}
}
