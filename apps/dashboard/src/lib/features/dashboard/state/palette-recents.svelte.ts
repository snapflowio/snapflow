/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PersistedState } from 'runed';
import { createContext } from 'svelte';
import * as z from 'zod';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import { PaletteScopeId } from '#lib/features/dashboard/lib/palette-scopes.ts';

const RECENTS_STORAGE_KEY = 'snapflow-palette-recents';
const RECENT_LIMIT = 5;
const RECENTS_KEY_SEPARATOR = ':';

const paletteRecentSchema = z.object({
	id: z.string(),
	label: z.string(),
	href: z.string(),
	scope: z.enum(PaletteScopeId).nullable(),
});

const storedRecentsSchema = z
	.record(z.string(), z.array(paletteRecentSchema).catch([]))
	.catch({});

export type PaletteRecent = z.infer<typeof paletteRecentSchema>;

type StoredRecents = z.infer<typeof storedRecentsSchema>;

const recentsSerializer = {
	serialize: JSON.stringify,
	deserialize: (stored: string): StoredRecents => {
		try {
			return storedRecentsSchema.parse(JSON.parse(stored));
		} catch {
			return {};
		}
	},
};

export class PaletteRecents {
	readonly #auth = getAuth();
	readonly #stored = new PersistedState<StoredRecents>(
		RECENTS_STORAGE_KEY,
		{},
		{ serializer: recentsSerializer, syncTabs: false }
	);
	readonly #key = $derived(
		this.#auth.user && this.#auth.activeOrganizationId
			? [this.#auth.user.id, this.#auth.activeOrganizationId].join(
					RECENTS_KEY_SEPARATOR
				)
			: null
	);

	readonly current: readonly PaletteRecent[] = $derived(
		this.#key ? (this.#stored.current[this.#key] ?? []) : []
	);

	remember = (entry: PaletteRecent): void => {
		const key = this.#key;
		if (!key) return;
		this.#stored.current = {
			...this.#stored.current,
			[key]: [
				entry,
				...this.current.filter((recent) => recent.href !== entry.href),
			].slice(0, RECENT_LIMIT),
		};
	};
}

export const [getPaletteRecents, setPaletteRecents] =
	createContext<PaletteRecents>();
