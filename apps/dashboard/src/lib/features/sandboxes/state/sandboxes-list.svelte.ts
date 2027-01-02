/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type SandboxListItem, SortDirection } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { toastSettled } from '#lib/api/errors/show-api-error.ts';
import {
	organizationLimitsQueryOptions,
	organizationUsageQueryOptions,
} from '#lib/api/organizations/limits.ts';
import { projectQueryOptions } from '#lib/api/projects.ts';
import {
	deleteSandboxMutationOptions,
	type SandboxLifecycleAction,
	type SandboxLifecycleRequest,
	sandboxBulkMutationOptions,
	sandboxLifecycleMutationOptions,
} from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import { sandboxListQueryOptions } from '#lib/api/sandboxes/sandboxes.ts';
import { allSnapshotsQueryOptions } from '#lib/api/snapshots.ts';
import type {
	ResourceFilterTag,
	ResourceSortConfig,
} from '#lib/components/resource/resource-options.ts';
import type { CursorResourcePaginationConfig } from '#lib/components/resource/resource-pagination.ts';
import type { ResourceSortDirection } from '#lib/components/resource/table/resource-table-sort.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import CreateSandboxModal from '#lib/features/sandboxes/components/create/create-sandbox-modal.svelte';
import SandboxEnvironmentModal, {
	type SandboxEnvironmentTarget,
} from '#lib/features/sandboxes/components/sandbox-environment-modal.svelte';
import type { SandboxEnvironmentPreset } from '#lib/features/sandboxes/lib/create/create-sandbox-schema.ts';
import {
	confirmSandboxAction,
	type SandboxActionRequest,
	type SandboxActionTarget,
} from '#lib/features/sandboxes/lib/sandbox-action-confirm.ts';
import { CHANGE_ENVIRONMENT_PERMISSION } from '#lib/features/sandboxes/lib/sandbox-environment.ts';
import {
	bulkResultMessage,
	CONFIRMED_LIFECYCLE_ACTIONS,
	SANDBOX_ACTION_COPY,
} from '#lib/features/sandboxes/lib/sandbox-list-actions.ts';
import {
	clearedSandboxParams,
	isSandboxSortField,
	isSandboxView,
	listSandboxesQuery,
	parseLabelFilter,
	SANDBOX_FILTER_KEYS,
	SANDBOX_SORT_OPTIONS,
	SANDBOX_VIEW_SEGMENTS,
	SandboxView,
	sandboxFilterTags,
	sandboxListSchema,
} from '#lib/features/sandboxes/lib/sandbox-list-schema.ts';
import {
	SandboxPage,
	sandboxPageHref,
} from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { SANDBOX_WRITE_PERMISSION_REASON } from '#lib/features/sandboxes/lib/sandbox-state.ts';
import {
	SANDBOX_CREATED,
	type SandboxCreationDraft,
	SandboxCreationDrafts,
} from '#lib/features/sandboxes/state/sandbox-creation.svelte.ts';
import { SandboxStartFlow } from '#lib/features/sandboxes/state/sandbox-start-flow.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { goto } from '$app/navigation';

const FIRST_PAGE = 1;
const CREATE_LABEL = 'New sandbox';
const LIMITS_LOADING_REASON = 'Loading limits';
const LIMITS_UNAVAILABLE_REASON = "Limits couldn't load";
const LIMITS_FAILED_MESSAGE = "Organization limits couldn't load";
const CREATE_OPTIONS = { size: ModalSize.Lg } as const;

export class SandboxesList {
	readonly #permission = getOrganizationPermission();
	readonly #drafts = new SandboxCreationDrafts();
	#creating = false;
	readonly #params = new SearchParams(sandboxListSchema);
	readonly #listQuery = $derived(listSandboxesQuery(this.#params.current));
	readonly #listKey = $derived(JSON.stringify(this.#listQuery));
	readonly #lifecycleMutation = createMutation(() =>
		sandboxLifecycleMutationOptions()
	);
	readonly #bulkMutation = createMutation(() => sandboxBulkMutationOptions());
	readonly #deleteMutation = createMutation(() =>
		deleteSandboxMutationOptions()
	);
	#reportedLimitsError = 0;

	readonly search = this.#params.text('search', { clears: ['cursor'] });
	readonly labelFilterError = $derived(
		parseLabelFilter(this.#params.current.labels).error
	);
	readonly sandboxesQuery = createQuery(() => ({
		...sandboxListQueryOptions(this.#listQuery),
		enabled: this.labelFilterError === null,
	}));
	readonly #projectQuery = createQuery(() => {
		const { project } = this.#params.current;
		return {
			...projectQueryOptions(project ?? ''),
			enabled: project !== undefined,
		};
	});
	readonly snapshotsQuery = createQuery(() => allSnapshotsQueryOptions());
	readonly usageQuery = createQuery(() => organizationUsageQueryOptions());
	readonly limitsQuery = createQuery(() => organizationLimitsQueryOptions());
	readonly startFlow = new SandboxStartFlow();
	readonly segments = SANDBOX_VIEW_SEGMENTS;
	readonly createLabel = CREATE_LABEL;

	readonly canWrite = $derived(this.#permission.can({ sandboxes: ['write'] }));
	readonly canDelete = $derived(
		this.#permission.can({ sandboxes: ['delete'] })
	);
	readonly canChangeEnvironment = $derived(
		this.#permission.can(CHANGE_ENVIRONMENT_PERMISSION)
	);
	readonly view = $derived(this.#params.current.view);
	acknowledgedIds: ReadonlySet<string> | null = $derived.by(() => {
		void this.#listKey;
		return null;
	});
	readonly #items = $derived(
		this.labelFilterError === null
			? (this.sandboxesQuery.data?.items ?? [])
			: []
	);
	readonly sandboxes: readonly SandboxListItem[] = $derived.by(() => {
		const known = this.acknowledgedIds;
		return known
			? this.#items.filter((item) => known.has(item.id))
			: this.#items;
	});
	readonly newCount = $derived(this.#items.length - this.sandboxes.length);
	selectedRowIds: string[] = $derived.by(() => {
		void this.#listKey;
		return [];
	});
	readonly createDisabledReason = $derived.by(() => {
		if (!this.canWrite) return SANDBOX_WRITE_PERMISSION_REASON;
		if (this.limitsQuery.isLoadingError) return LIMITS_UNAVAILABLE_REASON;
		return this.limitsQuery.isPending ? LIMITS_LOADING_REASON : null;
	});

	readonly pinnedMachineId = $derived(this.#params.current.machine ?? null);
	readonly presetSnapshot = $derived(this.#params.current.preset ?? null);
	readonly presetEnvironment: SandboxEnvironmentPreset | null = $derived.by(
		() => {
			const { project, environment } = this.#params.current;
			return project && environment
				? { projectId: project, environmentId: environment }
				: null;
		}
	);
	readonly #filterNames = $derived.by(() => ({
		project: this.#projectQuery.data?.name,
		environment: this.#projectQuery.data?.environments.find(
			({ id }) => id === this.#params.current.environment
		)?.name,
	}));
	readonly filterTags: ResourceFilterTag[] = $derived(
		sandboxFilterTags(this.#params.current, this.#filterNames).map((tag) => ({
			field: tag.field,
			value: tag.value,
			onRemove: () => void this.#params.update(clearedSandboxParams(tag.keys)),
		}))
	);
	readonly appliedSearch = $derived(this.#params.current.search.trim());
	readonly narrowed = $derived(
		this.appliedSearch !== '' ||
			this.filterTags.length > 0 ||
			this.view !== SandboxView.All
	);
	readonly narrowingCount = $derived(
		this.filterTags.length + (this.view === SandboxView.All ? 0 : 1)
	);
	readonly narrowingTags: ResourceFilterTag[] = $derived.by(() => {
		const segment = this.segments.find((item) => item.value === this.view);
		if (this.view === SandboxView.All || !segment) return this.filterTags;
		return [
			{
				field: 'View',
				value: segment.label,
				onRemove: () => this.changeView(SandboxView.All),
			},
			...this.filterTags,
		];
	});
	readonly sortConfig = $derived.by(
		(): ResourceSortConfig => ({
			options: SANDBOX_SORT_OPTIONS,
			active: {
				column: this.#params.current.sort,
				direction:
					this.#params.current.order === SortDirection.Asc ? 'asc' : 'desc',
			},
			onSort: this.#changeSort,
		})
	);
	readonly pagination = $derived.by((): CursorResourcePaginationConfig => {
		const cursors = this.#params.current.cursor;
		const nextCursor = this.sandboxesQuery.data?.nextCursor;
		return {
			mode: 'cursor',
			page: cursors.length + FIRST_PAGE,
			hasPrevious: cursors.length > 0,
			hasNext: Boolean(nextCursor),
			disabled: this.sandboxesQuery.isFetching,
			onPrevious: () =>
				void this.#params.update({ cursor: cursors.slice(0, -1) }),
			onNext: () => {
				if (nextCursor)
					void this.#params.update({ cursor: [...cursors, nextCursor] });
			},
		};
	});

	constructor() {
		$effect(() => {
			if (
				this.acknowledgedIds !== null ||
				this.sandboxesQuery.data === undefined ||
				this.sandboxesQuery.isPlaceholderData
			) {
				return;
			}
			this.acknowledgedIds = new Set(this.#items.map((item) => item.id));
		});
		$effect(() => {
			const failedAt = this.limitsQuery.errorUpdatedAt;
			if (
				!(this.canWrite && this.limitsQuery.isLoadingError) ||
				failedAt === this.#reportedLimitsError
			) {
				return;
			}
			this.#reportedLimitsError = failedAt;
			toast.error(LIMITS_FAILED_MESSAGE, {
				action: { label: 'Retry', onClick: this.retryLimits },
			});
		});
	}

	showNew = (): void => {
		this.acknowledgedIds = new Set(this.#items.map((item) => item.id));
	};

	changeView = (value: string): void => {
		if (!isSandboxView(value)) return;
		void this.#params.update({
			view: value === SandboxView.All ? undefined : value,
			state: undefined,
			cursor: undefined,
		});
	};

	openCreate = (): void => {
		if (this.createDisabledReason === null) this.#openCreate(null);
	};

	openCreateFromUrl = (): void => {
		const { create, machine } = this.#params.current;
		if (create || machine) this.#openCreate(null);
	};

	restoreCreateDraft = (draft: SandboxCreationDraft | null): void => {
		if (draft) this.#openCreate(draft);
	};

	captureCreateDraft = (): SandboxCreationDraft | null =>
		this.#drafts.capture();

	openTerminal = (sandbox: SandboxActionTarget): void => {
		void goto(sandboxPageHref(sandbox.id, SandboxPage.Terminal));
	};

	retryLimits = (): void => {
		void this.limitsQuery.refetch();
	};

	clearSearchAndFilters = (): void => {
		this.search.value = '';
		void this.search.flush();
		void this.#params.update(
			clearedSandboxParams(['search', 'view', ...SANDBOX_FILTER_KEYS])
		);
	};

	changeEnvironment = (sandbox: SandboxEnvironmentTarget): void => {
		void modals.open(SandboxEnvironmentModal, { sandbox });
	};

	requestDelete = (targets: SandboxActionRequest['targets']): void => {
		if (targets.length > 0) this.#confirm({ action: 'delete', targets });
	};

	runAction = (
		action: SandboxLifecycleAction,
		targets: SandboxActionRequest['targets']
	): void => {
		const [sandbox] = targets;
		const confirmed = CONFIRMED_LIFECYCLE_ACTIONS.has(action);
		if (targets.length === 1 && sandbox && action === 'start') {
			this.startFlow.start(sandbox.id);
		} else if (targets.length === 1 && sandbox && !confirmed) {
			this.#runSingle({ action }, sandbox);
		} else if (targets.length > 0) {
			this.#confirm({ action, targets });
		}
	};

	#openCreate(draft: SandboxCreationDraft | null): void {
		if (this.#creating || !(this.#permission.isPending || this.canWrite)) {
			return;
		}
		this.#creating = true;
		void modals
			.open(
				CreateSandboxModal,
				{
					limitsQuery: this.limitsQuery,
					snapshotsQuery: this.snapshotsQuery,
					usageQuery: this.usageQuery,
					drafts: this.#drafts,
					draft,
					pinnedMachineId: this.pinnedMachineId,
					presetEnvironment: this.presetEnvironment,
					presetSnapshot: this.presetSnapshot,
				},
				CREATE_OPTIONS
			)
			.then((result) => {
				this.#creating = false;
				if (result !== SANDBOX_CREATED) this.#clearCreateParams();
			});
	}

	#clearCreateParams(): void {
		const { create, machine, preset } = this.#params.current;
		if (!(machine || create || preset)) return;
		void this.#params.update({
			machine: undefined,
			create: undefined,
			preset: undefined,
		});
	}

	#confirm(request: SandboxActionRequest): void {
		confirmSandboxAction(request, this.#perform);
	}

	#perform = async ({
		action,
		targets,
		stop,
	}: SandboxActionRequest): Promise<() => void> => {
		const [sandbox] = targets;
		if (action !== 'delete' && targets.length === 1 && sandbox) {
			await this.#lifecycleMutation.mutateAsync({ sandbox, action, stop });
			return () =>
				toast.success(`${SANDBOX_ACTION_COPY[action].label} requested`);
		}
		if (action === 'delete' && targets.length === 1 && sandbox) {
			const deleted = await this.#deleteMutation.mutateAsync(sandbox);
			return () => {
				this.selectedRowIds = [];
				toast.success(`Deleted ${deleted.name}`);
			};
		}
		const settled = await this.#bulkMutation.mutateAsync({
			action,
			sandboxes: targets,
			stop,
		});
		return () => {
			const failedTargets = settled.failed.map(({ item }) => item);
			this.selectedRowIds = failedTargets.map((target) => target.id);
			toastSettled(
				settled,
				bulkResultMessage(action, settled.succeeded.length),
				{
					label: 'Retry',
					onClick: () =>
						this.#confirm({ action, targets: failedTargets, stop }),
				}
			);
		};
	};

	#runSingle(
		request: SandboxLifecycleRequest,
		sandbox: SandboxActionTarget
	): void {
		this.#lifecycleMutation.mutate(
			{ sandbox, ...request },
			{
				onSuccess: () => {
					toast.success(
						`${SANDBOX_ACTION_COPY[request.action].label} requested`
					);
				},
			}
		);
	}

	#changeSort = (column: string, direction: ResourceSortDirection): void => {
		if (!isSandboxSortField(column)) return;
		void this.#params.update({
			sort: column,
			order: direction === 'asc' ? SortDirection.Asc : SortDirection.Desc,
			cursor: undefined,
		});
	};
}
