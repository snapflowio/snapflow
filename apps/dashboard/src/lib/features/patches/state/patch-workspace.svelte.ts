/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ApplicationSourceType,
	RepositoryEntryType,
	type ServicePatch,
	ServicePatchType,
} from '@snapflow/api-client';
import {
	createMutation,
	type QueryClient,
	useQueryClient,
} from '@tanstack/svelte-query';
import { createContext } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';
import { saveServicePatchMutationOptions } from '#lib/api/services/patches.ts';
import {
	refreshRepository,
	repositoryDirectoryQueryOptions,
} from '#lib/api/services/repository.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import {
	type GitSourceService,
	hasRepository,
} from '#lib/features/git-sources/lib/git-source.ts';
import PatchPathModal from '#lib/features/patches/components/patch-path-modal.svelte';
import {
	deletePatchCopy,
	markForDeletionCopy,
	PatchView,
	patchesSearchSchema,
} from '#lib/features/patches/lib/patch.ts';
import {
	ancestorPaths,
	parentPath,
} from '#lib/features/patches/lib/patch-path.ts';
import {
	ServicePage,
	servicePageHref,
} from '#lib/features/services/lib/navigation/service-routes.ts';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { goto } from '$app/navigation';
import type { PatchDraft } from './patch-draft.svelte.ts';
import type { PatchesList } from './patches-list.svelte.ts';

interface PatchWorkspaceOptions {
	readonly service: ServiceDetail;
	readonly list: PatchesList;
	readonly source: () => GitSourceService | null;
}

export class PatchWorkspace {
	readonly #options: PatchWorkspaceOptions;
	readonly #queryClient: QueryClient;
	readonly #search = new SearchParams(patchesSearchSchema);
	readonly #expanded = new SvelteSet<string>();
	readonly marking;

	repositoryOpen = $state(false);
	newPath = $state<string | null>(null);
	#draft = $state.raw<PatchDraft | null>(null);
	#revision = $state(0);

	readonly open = $derived(this.#search.current.view === PatchView.Files);
	readonly path = $derived(this.#search.current.file ?? null);
	readonly canBrowse = $derived.by(() => {
		const source = this.#options.source();
		return this.canWrite && source !== null && hasRepository(source);
	});
	readonly browsing = $derived(this.repositoryOpen && this.canBrowse);
	readonly startsBuilder = $derived.by(
		() => this.#options.source()?.sourceType === ApplicationSourceType.Git
	);
	#shownPatch: ServicePatch | null = null;
	readonly patch: ServicePatch | null = $derived.by(() => {
		const latest =
			this.path === null ? null : this.#options.list.find(this.path);
		const editing = this.#draft?.dirty && this.#draft.filePath === this.path;
		if (!editing) this.#shownPatch = latest;
		return this.#shownPatch;
	});

	readonly documentKey = $derived(JSON.stringify([this.path, this.#revision]));

	constructor(
		options: PatchWorkspaceOptions,
		queryClient: QueryClient = useQueryClient()
	) {
		this.#options = options;
		this.#queryClient = queryClient;
		this.marking = createMutation(() =>
			saveServicePatchMutationOptions(this.serviceId)
		);
	}

	get list(): PatchesList {
		return this.#options.list;
	}

	get serviceId(): string {
		return this.#options.service.serviceId;
	}

	get canWrite(): boolean {
		return this.#options.service.canWrite;
	}

	get listHref(): string {
		const { service, projectId } = this.#options.service;
		return servicePageHref(service, projectId, ServicePage.Patches);
	}

	track = (draft: PatchDraft): (() => void) => {
		this.#draft = draft;
		return () => {
			if (this.#draft === draft) this.#draft = null;
		};
	};

	startNaming = (): void => {
		void modals.open(PatchPathModal, {
			isDirectory: this.isDirectory,
			onSubmit: this.openByPath,
		});
	};

	isExpanded = (path: string): boolean => this.#expanded.has(path);

	toggleDirectory = (path: string): void => {
		if (!this.#expanded.delete(path)) this.#expanded.add(path);
	};

	add = (): void => {
		if (!this.canBrowse) {
			this.startNaming();
			return;
		}
		this.repositoryOpen = true;
		void this.#show(null);
	};

	edit = ({ filePath }: ServicePatch): void => {
		this.repositoryOpen = false;
		void this.#show(filePath);
	};

	browse = (): void => {
		if (this.path) {
			for (const ancestor of ancestorPaths(this.path)) {
				this.#expanded.add(ancestor);
			}
		}
		this.repositoryOpen = true;
	};

	select = (path: string | null): void => {
		if (this.open) void this.#search.update({ file: path ?? undefined });
		else void this.#show(path);
	};

	isDirectory = (path: string): boolean =>
		this.#entryType(path) === RepositoryEntryType.Directory;

	openByPath = (path: string): void => {
		const exists =
			this.list.find(path) !== null || this.#entryType(path) !== undefined;
		this.newPath = exists ? null : path;
		this.select(path);
	};

	refreshRepository = (): Promise<void> =>
		refreshRepository(this.#queryClient, this.serviceId);

	reload = async (): Promise<void> => {
		const { isError } = await this.list.query.refetch();
		if (isError) return;
		this.#draft?.discard();
		this.#revision += 1;
	};

	requestMark = (filePath: string): void => {
		if (this.#draft?.dirty || this.patch) {
			void confirm({
				...markForDeletionCopy(filePath),
				tone: ConfirmTone.Danger,
				action: () => this.#mark(filePath),
			});
			return;
		}
		this.marking.mutate(this.#markVariables(filePath), {
			onSuccess: () => this.#draft?.discard(),
		});
	};

	requestDelete = (patch: ServicePatch): void => {
		void confirm({
			...deletePatchCopy(patch),
			tone: ConfirmTone.Danger,
			action: () => this.#remove(patch),
		});
	};

	#markVariables(filePath: string) {
		return {
			current: this.list.find(filePath),
			body: { type: ServicePatchType.Delete, filePath },
		};
	}

	async #mark(filePath: string): Promise<void> {
		await this.marking.mutateAsync(this.#markVariables(filePath));
		this.#draft?.discard();
	}

	async #remove(patch: ServicePatch): Promise<void> {
		await this.list.removal.mutateAsync(patch);
		if (this.path !== patch.filePath) return;
		this.#draft?.discard();
		this.newPath = null;
		if (patch.type === ServicePatchType.Create) this.select(null);
	}

	#entryType(path: string): RepositoryEntryType | undefined {
		return this.#queryClient
			.getQueryData(
				repositoryDirectoryQueryOptions(this.serviceId, parentPath(path))
					.queryKey
			)
			?.entries.find((entry) => entry.path === path)?.type;
	}

	#show(file: string | null): Promise<void> {
		const params = new URLSearchParams({
			view: PatchView.Files,
			...(file !== null && { file }),
		});
		return goto(`${this.listHref}?${params}`);
	}
}

export const [getPatchWorkspace, setPatchWorkspace] =
	createContext<PatchWorkspace>();
