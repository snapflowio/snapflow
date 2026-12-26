/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Sandbox } from '@snapflow/api-client';
import { useQueryClient } from '@tanstack/svelte-query';
import {
	type SettledFailure,
	settleEach,
} from '#lib/api/client/settle-each.ts';
import { showApiError, toastSettled } from '#lib/api/errors/show-api-error.ts';
import {
	sandboxForkChildrenQueryOptions,
	sandboxForksScopeKey,
} from '#lib/api/sandboxes/sandbox-forks.ts';
import { deleteSandboxById } from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import { sandboxChangeQueryKeys } from '#lib/api/sandboxes/sandboxes.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import RecursiveDeleteSandboxModal from '#lib/features/sandboxes/components/recovery/recursive-delete-sandbox-modal.svelte';
import { sandboxCountLabel } from '#lib/features/sandboxes/lib/sandbox-list-actions.ts';
import { liveForks } from '#lib/features/sandboxes/lib/sandbox-recovery.ts';

export interface RecursiveSandboxDeleteArgs {
	onDeleted: () => void;
	sandbox: Sandbox;
}

interface ForkTreeEntry {
	sandbox: Sandbox;
	parentId: string | null;
	depth: number;
}

function deepestFirst(entries: readonly ForkTreeEntry[]): ForkTreeEntry[][] {
	const levels = Map.groupBy(entries, (entry) => entry.depth);
	return [...levels.keys()]
		.toSorted((left, right) => right - left)
		.map((depth) => levels.get(depth) ?? []);
}

export class RecursiveSandboxDelete {
	loading = $state(false);
	deleting = $state(false);
	progress = $state(0);
	#entries = $state.raw<readonly ForkTreeEntry[]>([]);
	readonly sandboxes: readonly Sandbox[] = $derived(
		deepestFirst(this.#entries)
			.flat()
			.map((entry) => entry.sandbox)
	);
	readonly #args: () => RecursiveSandboxDeleteArgs;
	readonly #queryClient = useQueryClient();
	#controller = new AbortController();

	constructor(args: () => RecursiveSandboxDeleteArgs) {
		this.#args = args;
	}

	get rootName(): string {
		return this.#args().sandbox.name;
	}

	async #collect(root: Sandbox): Promise<ForkTreeEntry[]> {
		const entries: ForkTreeEntry[] = [
			{ sandbox: root, parentId: null, depth: 0 },
		];
		for (const entry of entries) {
			const forks = await this.#queryClient.query({
				...sandboxForkChildrenQueryOptions(entry.sandbox.id),
				staleTime: 0,
			});
			entries.push(
				...liveForks(forks).map((fork) => ({
					sandbox: fork,
					parentId: entry.sandbox.id,
					depth: entry.depth + 1,
				}))
			);
		}
		return entries;
	}

	#load = async (): Promise<void> => {
		this.#controller.abort();
		this.#controller = new AbortController();
		const { signal } = this.#controller;
		this.loading = true;
		try {
			const entries = await this.#collect(this.#args().sandbox);
			if (!signal.aborted) this.#entries = entries;
		} catch (error) {
			if (!signal.aborted) {
				showApiError(error, 'Failed to load sandbox fork tree');
			}
		} finally {
			if (!signal.aborted) this.loading = false;
		}
	};

	open = async (): Promise<void> => {
		this.progress = 0;
		this.#entries = [];
		void this.#load();
		await modals.open(RecursiveDeleteSandboxModal, { deletion: this });
		this.#controller.abort();
	};

	deleteTree = async (): Promise<boolean> => {
		this.deleting = true;
		this.progress = 0;
		const blocked = new Set<string>();
		const succeeded: Sandbox[] = [];
		const failed: SettledFailure<Sandbox>[] = [];
		let skipped = 0;
		let settled = 0;
		for (const level of deepestFirst(this.#entries)) {
			const ready = level.filter((entry) => !blocked.has(entry.sandbox.id));
			for (const entry of level) {
				if (blocked.has(entry.sandbox.id) && entry.parentId) {
					blocked.add(entry.parentId);
				}
			}
			skipped += level.length - ready.length;
			const result = await settleEach(
				ready,
				(entry) => deleteSandboxById(entry.sandbox.id),
				{ onSettled: (count) => (this.progress = settled + count) }
			);
			settled += level.length;
			this.progress = settled;
			succeeded.push(...result.succeeded.map((entry) => entry.sandbox));
			for (const { error, item } of result.failed) {
				failed.push({ error, item: item.sandbox });
				if (item.parentId) blocked.add(item.parentId);
			}
		}
		this.deleting = false;
		const root = this.#args().sandbox;
		for (const queryKey of [
			...sandboxChangeQueryKeys(root.id),
			sandboxForksScopeKey,
		]) {
			void this.#queryClient.invalidateQueries({ queryKey });
		}
		const skippedNote = skipped > 0 ? `, ${skipped} skipped` : '';
		toastSettled(
			{ failed, succeeded },
			`${sandboxCountLabel(succeeded.length)} deleted${skippedNote}`
		);
		if (failed.length === 0) {
			this.#args().onDeleted();
			return true;
		}
		await this.#load();
		return false;
	};
}
