/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ProjectSummary } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { PersistedState } from 'runed';
import {
	allProjectsQueryOptions,
	deleteProjectMutationOptions,
} from '#lib/api/projects.ts';
import { tagsQueryOptions } from '#lib/api/tags.ts';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import { CollectionView } from '#lib/components/resource/collection-view.ts';
import {
	activeSort,
	resourceListSortConfig,
	sortRows,
} from '#lib/components/resource/resource-list.ts';
import type {
	ResourceFilterTag,
	ResourceSortConfig,
} from '#lib/components/resource/resource-options.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { projectVariablesHref } from '#lib/features/environments/lib/environment-routes.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import DuplicateProjectSource from '#lib/features/projects/components/duplicate-project-source.svelte';
import ExportProjectModal from '#lib/features/projects/components/export-project-modal.svelte';
import ImportProjectModal from '#lib/features/projects/components/import-project-modal.svelte';
import ProjectModal from '#lib/features/projects/components/project-modal.svelte';
import {
	EXPORT_PROJECT_PERMISSIONS,
	IMPORT_PROJECT_PERMISSIONS,
} from '#lib/features/projects/lib/project-transfer.ts';
import {
	deleteProjectCopy,
	matchesProject,
	PROJECT_SORT_ACCESSORS,
	PROJECT_SORT_OPTIONS,
	projectsSearchSchema,
} from '#lib/features/projects/lib/projects-list.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { afterNavigate, goto } from '$app/navigation';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import Download from '~icons/keyline-icons/download-two-tone';
import Pen from '~icons/keyline-icons/pen-two-tone';
import SquareTerminal from '~icons/keyline-icons/square-terminal-two-tone';
import Upload from '~icons/keyline-icons/upload-two-tone';

const VIEW_STORAGE_KEY = 'snapflow-projects-view';
const NO_WRITE_REASON = 'You need project write access';
const DUPLICATE_OPTIONS = { size: ModalSize.Lg } as const;

export class ProjectsList {
	readonly #permission = getOrganizationPermission();
	readonly #params = new SearchParams(projectsSearchSchema);

	readonly search = this.#params.text('search');
	readonly view = new PersistedState<CollectionView>(
		VIEW_STORAGE_KEY,
		CollectionView.Grid
	);
	readonly projectsQuery = createQuery(() => allProjectsQueryOptions());
	readonly tagsQuery = createQuery(() => tagsQueryOptions());
	readonly deleteMutation = createMutation(() =>
		deleteProjectMutationOptions()
	);

	readonly seesAllProjects = $derived(this.#permission.seesAllProjects);
	readonly canWrite = $derived(this.#permission.can({ projects: ['write'] }));
	readonly canDelete = $derived(this.#permission.can({ projects: ['delete'] }));
	readonly canDuplicate = $derived(
		this.#permission.can({ projects: ['write'] }) &&
			this.#permission.can({ services: ['write'] })
	);
	readonly canExport = $derived(
		EXPORT_PROJECT_PERMISSIONS.every(this.#permission.can)
	);
	readonly headerActions: readonly HeaderAction[] = $derived([
		{
			id: 'import',
			label: 'Import',
			icon: Upload,
			visible: IMPORT_PROJECT_PERMISSIONS.every(this.#permission.can),
			onSelect: () => {
				void modals.open(ImportProjectModal, {});
			},
		},
	]);
	readonly canReadEnv = $derived(this.#permission.can({ env_vars: ['read'] }));
	readonly tagIds = $derived(this.#params.current.tag);
	readonly #sort = $derived(
		activeSort(this.#params.current.sort, this.#params.current.dir)
	);
	readonly tagOptions: readonly ChipOption[] = $derived(
		(this.tagsQuery.data ?? []).map((tag) => ({
			label: tag.name,
			value: tag.id,
		}))
	);
	readonly projects: readonly ProjectSummary[] = $derived.by(() => {
		const query = this.search.value.trim();
		const filtered = (this.projectsQuery.data ?? []).filter((project) =>
			matchesProject(project, query, this.tagIds)
		);
		return sortRows(filtered, this.#sort, PROJECT_SORT_ACCESSORS);
	});
	readonly sortConfig: ResourceSortConfig = $derived(
		resourceListSortConfig(
			PROJECT_SORT_OPTIONS,
			this.#sort,
			(column, direction) => {
				void this.#params.update({ sort: column, dir: direction });
			}
		)
	);
	readonly filterTags: ResourceFilterTag[] = $derived(
		this.tagOptions
			.filter((option) => this.tagIds.includes(option.value))
			.map((option) => ({
				field: 'Tag',
				value: option.label,
				onRemove: () =>
					this.setTagIds(this.tagIds.filter((id) => id !== option.value)),
			}))
	);
	readonly createDisabledReason = $derived(
		this.canWrite ? undefined : NO_WRITE_REASON
	);

	constructor() {
		afterNavigate(() => {
			if (this.#params.current.create && this.canWrite) this.openCreate();
		});
	}

	openCreate = (): void => {
		void modals.open(ProjectModal, { project: null }).then(() => {
			if (this.#params.current.create) {
				void this.#params.update({ create: undefined });
			}
		});
	};

	setTagIds = (values: readonly string[]): void => {
		void this.#params.update({ tag: [...values] });
	};

	clearSearchAndFilters = (): void => {
		this.search.value = '';
		void this.#params.update({ search: '', tag: [] });
	};

	requestDelete = (project: ProjectSummary): void => {
		void confirm({
			...deleteProjectCopy(project),
			tone: ConfirmTone.Danger,
			action: () => this.deleteMutation.mutateAsync(project),
		});
	};

	actions = (project: ProjectSummary): ResourceRowAction[] => [
		{
			icon: SquareTerminal,
			label: 'Project environment',
			onSelect: () => void goto(projectVariablesHref(project.id)),
			visible: this.canReadEnv,
		},
		{
			icon: Pen,
			label: 'Update',
			onSelect: () => {
				void modals.open(ProjectModal, { project });
			},
			visible: this.canWrite,
		},
		{
			icon: Copy,
			label: 'Duplicate',
			onSelect: () => {
				void modals.open(
					DuplicateProjectSource,
					{ projectId: project.id },
					DUPLICATE_OPTIONS
				);
			},
			visible: this.canDuplicate,
		},
		{
			icon: Download,
			label: 'Export',
			onSelect: () => {
				void modals.open(ExportProjectModal, { projectId: project.id });
			},
			visible: this.canExport,
		},
		{
			icon: Bin2,
			label: 'Delete',
			destructive: true,
			onSelect: () => this.requestDelete(project),
			visible: this.canDelete,
		},
	];
}
