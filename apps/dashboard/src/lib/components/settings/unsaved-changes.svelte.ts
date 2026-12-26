/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createContext, onDestroy } from 'svelte';

interface UnsavedChangesSource {
	dirty: boolean;
	discard?: () => void;
}

type ReadUnsavedChanges = () => UnsavedChangesSource;

export class UnsavedChanges {
	readonly #sources = new Set<ReadUnsavedChanges>();

	get dirty(): boolean {
		return this.#dirtySources().length > 0;
	}

	register(source: ReadUnsavedChanges): () => void {
		this.#sources.add(source);
		return () => {
			this.#sources.delete(source);
		};
	}

	discard(): void {
		for (const { discard } of this.#dirtySources()) discard?.();
	}

	#dirtySources(): UnsavedChangesSource[] {
		return [...this.#sources]
			.map((read) => read())
			.filter(({ dirty }) => dirty);
	}
}

export const [getUnsavedChanges, setUnsavedChanges] =
	createContext<UnsavedChanges>();

export function useUnsavedChanges(source: ReadUnsavedChanges): void {
	onDestroy(getUnsavedChanges().register(source));
}
