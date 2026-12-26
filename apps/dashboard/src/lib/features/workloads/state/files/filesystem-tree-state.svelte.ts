/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	createQueries,
	type QueryClient,
	type QueryObserverResult,
	useQueryClient,
} from '@tanstack/svelte-query';
import { SvelteSet } from 'svelte/reactivity';
import {
	directoryQueryOptions,
	filesystemQueryKeys,
} from '#lib/api/workloads/files-queries.ts';
import {
	type FilesystemNode,
	getFilesystemAncestorPaths,
	getFilesystemParentPath,
	ROOT_PATH,
} from '#lib/api/workloads/filesystem-path.ts';
import type { ToolboxClient } from '#lib/api/workloads/toolbox.ts';
import {
	type FilesystemTreeEntry,
	ROOT_ENTRY,
} from '#lib/features/workloads/lib/files/filesystem-tree-drop-target.ts';
import { FilesystemTreeDrag } from './filesystem-tree-drag.svelte.ts';
import { FilesystemTreeKeyboard } from './filesystem-tree-keyboard.svelte.ts';

export const FILE_TREE_ROW_HEIGHT = 32;
export const FILE_TREE_OVERSCAN = 12;
export const FILE_TREE_EDGE_PADDING = 8;
export const FILE_TREE_INDENT_PIXELS = 16;

export interface FilesystemTreeOptions {
	client: ToolboxClient;
	onMove: (source: string, destination: string) => Promise<void>;
	onPrimaryAction: (path: string) => void;
	scrollToIndex: (index: number) => void;
}

type DirectoryResult = QueryObserverResult<FilesystemNode[]>;

interface DirectoryResults {
	readonly byPath: ReadonlyMap<string, DirectoryResult>;
}

export class FilesystemTree {
	readonly #options: () => FilesystemTreeOptions;
	readonly #queryClient: QueryClient;
	readonly #expanded = new SvelteSet<string>([ROOT_PATH]);
	readonly #directories: DirectoryResults;

	readonly rows: readonly FilesystemTreeEntry[] = $derived.by(() =>
		this.#flatten()
	);
	readonly #entries = $derived(
		new Map(this.rows.map((entry) => [entry.node.path, entry]))
	);
	readonly failedDirectoryPath: string | null = $derived.by(() => {
		for (const [path, directory] of this.#directories.byPath) {
			if (directory.isError) return path;
		}
		return null;
	});
	readonly keyboard: FilesystemTreeKeyboard;
	readonly drag: FilesystemTreeDrag;

	constructor(
		options: () => FilesystemTreeOptions,
		queryClient: QueryClient = useQueryClient()
	) {
		this.#options = options;
		this.#queryClient = queryClient;
		this.#directories = createQueries(() => {
			const paths = [...this.#expanded];
			return {
				queries: paths.map((path) =>
					directoryQueryOptions(this.#options().client, path)
				),
				combine: (results): DirectoryResults => ({
					byPath: new Map(
						paths.flatMap((path, index) => {
							const result = results[index];
							return result ? [[path, result] as const] : [];
						})
					),
				}),
			};
		});
		const tree = this;
		this.keyboard = new FilesystemTreeKeyboard({
			get rows() {
				return tree.rows;
			},
			drag: {
				get active() {
					return tree.drag.active;
				},
				start: () => this.drag.startKeyboard(),
				move: (isUp) => this.drag.moveKeyboard(isUp),
				complete: (event) => this.drag.completeKeyboard(event),
				cancel: () => this.drag.cancelKeyboard(),
			},
			indexOf: this.#indexOf,
			isExpanded: this.isExpanded,
			expandItem: this.expandItem,
			collapseItem: this.collapseItem,
			scrollToIndex: (index) => this.#options().scrollToIndex(index),
		});
		this.drag = new FilesystemTreeDrag({
			get rows() {
				return tree.rows;
			},
			get focusedEntry() {
				return tree.keyboard.focusedEntry;
			},
			entry: this.#entry,
			indexOf: this.#indexOf,
			isFolder: this.#isFolder,
			isExpanded: this.isExpanded,
			expandItem: this.expandItem,
			refreshPath: this.refreshPath,
			focusPath: (path) => this.keyboard.focusPath(path),
			setFocusedPath: (path) => this.keyboard.setFocusedPath(path),
			scrollToIndex: (index) => this.#options().scrollToIndex(index),
			move: (source, destination) =>
				this.#options().onMove(source, destination),
		});
	}

	get rootLoading(): boolean {
		return this.isLoading(ROOT_PATH) && this.rows.length <= 1;
	}

	isExpanded = (path: string): boolean => this.#expanded.has(path);

	isLoading = (path: string): boolean =>
		this.#directories.byPath.get(path)?.isPending ?? false;

	expandItem = (path: string): void => {
		if (this.#isFolder(path)) this.#expanded.add(path);
	};

	collapseItem = (path: string): void => {
		if (this.#isFolder(path)) this.#expanded.delete(path);
	};

	collapseAll = (): void => {
		this.#expanded.clear();
		this.#expanded.add(ROOT_PATH);
	};

	toggleRow = (path: string): void => {
		if (this.isExpanded(path)) this.collapseItem(path);
		else this.expandItem(path);
	};

	activateRow = (path: string): void => {
		this.keyboard.setFocusedPath(path);
		this.#options().onPrimaryAction(path);
		this.expandItem(path);
	};

	refreshPath = (path: string): Promise<void> =>
		this.#queryClient.invalidateQueries({
			queryKey: filesystemQueryKeys.directory(
				this.#options().client.scope,
				path
			),
		});

	expandPathAncestors = async (path: string): Promise<void> => {
		for (const ancestorPath of getFilesystemAncestorPaths(
			getFilesystemParentPath(path)
		)) {
			this.#expanded.add(ancestorPath);
			await this.#fetchDirectory(ancestorPath);
		}
	};

	captureExpanded = (): string[] => [...this.#expanded];

	restoreExpanded = (paths: readonly string[]): void => {
		const restored = new Set(paths);
		for (const path of restored) {
			const reachable = getFilesystemAncestorPaths(
				getFilesystemParentPath(path)
			).every((ancestorPath) => restored.has(ancestorPath));
			if (path === ROOT_PATH || !reachable) continue;
			this.#expanded.add(path);
			void this.#fetchDirectory(path).then((loaded) => {
				if (!loaded) this.#expanded.delete(path);
			});
		}
	};

	#fetchDirectory(path: string): Promise<boolean> {
		return this.#queryClient
			.query({
				...directoryQueryOptions(this.#options().client, path),
				staleTime: 0,
			})
			.then(
				() => true,
				() => false
			);
	}

	#flatten(): FilesystemTreeEntry[] {
		const rows: FilesystemTreeEntry[] = [];
		const visit = (parentPath: string, level: number) => {
			const children = this.#directories.byPath.get(parentPath)?.data ?? [];
			children.forEach((node, posInSet) => {
				rows.push({
					index: rows.length,
					level,
					node,
					parentPath,
					posInSet,
					setSize: children.length,
				});
				if (this.#expanded.has(node.path)) visit(node.path, level + 1);
			});
		};
		visit(ROOT_PATH, 0);
		return rows;
	}

	#indexOf = (path: string): number | undefined =>
		this.#entries.get(path)?.index;

	#entry = (path: string): FilesystemTreeEntry | undefined =>
		path === ROOT_PATH ? ROOT_ENTRY : this.#entries.get(path);

	#isFolder = (path: string): boolean => this.#entry(path)?.node.isDir ?? false;
}
