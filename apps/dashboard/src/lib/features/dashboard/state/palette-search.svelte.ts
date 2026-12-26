/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createQuery } from '@tanstack/svelte-query';
import { Debounced } from 'runed';
import { allMachinesQueryOptions } from '#lib/api/machines/machines.ts';
import { projectSearchQueryOptions } from '#lib/api/projects.ts';
import { sandboxListQueryOptions } from '#lib/api/sandboxes/sandboxes.ts';
import { serviceSearchQueryOptions } from '#lib/api/services/services.ts';
import { allSnapshotsQueryOptions } from '#lib/api/snapshots.ts';
import {
	GLOBAL_PALETTE_SCOPE_IDS,
	machineScopeItem,
	namedMatching,
	PALETTE_SCOPES,
	PALETTE_SEARCH_LIMIT,
	type PaletteScope,
	PaletteScopeId,
	type PaletteScopeItem,
	projectScopeItem,
	sandboxScopeItem,
	serviceScopeItem,
	snapshotScopeItem,
} from '#lib/features/dashboard/lib/palette-scopes.ts';
import { getGlobalCommands } from '#lib/features/dashboard/state/global-commands.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';

const SEARCH_DEBOUNCE_MS = 250;

export class PaletteSearch {
	scope = $state<PaletteScopeId | null>(null);
	search = $state('');
	readonly #permission = getOrganizationPermission();
	readonly #commands = getGlobalCommands();
	readonly #term = new Debounced(() => this.search.trim(), SEARCH_DEBOUNCE_MS);
	readonly #name = $derived(this.#term.current || undefined);

	readonly scopes: readonly PaletteScope[] = $derived(
		Object.values(PALETTE_SCOPES).filter((scope) =>
			this.#permission.can(scope.permission)
		)
	);
	readonly activeScope: PaletteScope | null = $derived(
		this.scope ? PALETTE_SCOPES[this.scope] : null
	);
	readonly #liveScopes: readonly PaletteScope[] = $derived.by(() => {
		if (this.activeScope) return [this.activeScope];
		if (!this.#term.current) return [];
		return this.scopes.filter(({ id }) =>
			GLOBAL_PALETTE_SCOPE_IDS.includes(id)
		);
	});

	readonly #sandboxes = createQuery(() => ({
		...sandboxListQueryOptions({
			name: this.#name,
			limit: PALETTE_SEARCH_LIMIT,
		}),
		enabled: this.#searching(PaletteScopeId.Sandboxes),
	}));
	readonly #projects = createQuery(() => ({
		...projectSearchQueryOptions(this.#term.current, PALETTE_SEARCH_LIMIT),
		enabled: this.#searching(PaletteScopeId.Projects),
	}));
	readonly #services = createQuery(() => ({
		...serviceSearchQueryOptions(this.#term.current, PALETTE_SEARCH_LIMIT),
		enabled: this.#searching(PaletteScopeId.Services),
	}));
	readonly #machines = createQuery(() => ({
		...allMachinesQueryOptions(),
		enabled: this.#searching(PaletteScopeId.Machines),
	}));
	readonly #snapshots = createQuery(() => ({
		...allSnapshotsQueryOptions(),
		enabled: this.#searching(PaletteScopeId.Snapshots),
	}));

	readonly results = $derived.by(() =>
		this.#liveScopes.map((scope) => ({
			scope,
			items: this.#itemsOf(scope.id),
		}))
	);

	readonly fetching = $derived.by(
		() =>
			this.search.trim() !== this.#term.current ||
			this.#liveScopes.some(({ id }) => this.#queryOf(id).isFetching)
	);
	readonly failed = $derived.by(
		() =>
			!this.fetching &&
			this.#liveScopes.some(({ id }) => this.#queryOf(id).isError)
	);

	#itemsOf(id: PaletteScopeId): readonly PaletteScopeItem[] {
		switch (id) {
			case PaletteScopeId.Projects:
				return (this.#projects.data?.items ?? []).map(projectScopeItem);
			case PaletteScopeId.Services:
				return (this.#services.data?.items ?? []).map(serviceScopeItem);
			case PaletteScopeId.Sandboxes:
				return (this.#sandboxes.data?.items ?? []).map(sandboxScopeItem);
			case PaletteScopeId.Machines:
				return namedMatching(this.#machines.data ?? [], this.#term.current).map(
					machineScopeItem
				);
			case PaletteScopeId.Snapshots:
				return namedMatching(
					this.#snapshots.data ?? [],
					this.#term.current
				).map(snapshotScopeItem);
		}
	}

	#queryOf(id: PaletteScopeId) {
		switch (id) {
			case PaletteScopeId.Projects:
				return this.#projects;
			case PaletteScopeId.Services:
				return this.#services;
			case PaletteScopeId.Sandboxes:
				return this.#sandboxes;
			case PaletteScopeId.Machines:
				return this.#machines;
			case PaletteScopeId.Snapshots:
				return this.#snapshots;
		}
	}

	#searching(id: PaletteScopeId): boolean {
		return (
			this.#commands.paletteOpen &&
			this.#liveScopes.some((scope) => scope.id === id)
		);
	}

	enter = (id: PaletteScopeId): void => {
		this.scope = id;
		this.search = '';
	};

	reset = (): void => {
		this.scope = null;
		this.search = '';
	};
}
