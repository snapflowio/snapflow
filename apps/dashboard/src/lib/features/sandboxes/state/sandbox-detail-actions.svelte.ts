/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Sandbox } from '@snapflow/api-client';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { createContext } from 'svelte';
import { sandboxBuildLogsQueryOptions } from '#lib/api/logs.ts';
import {
	deleteSandboxMutationOptions,
	type SandboxLifecycleAction,
	sandboxActionMutationOptions,
} from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import type { ResourceCrumb } from '#lib/components/resource/resource-breadcrumbs.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { copyWithToast } from '#lib/components/ui/clipboard/copy-with-toast.ts';
import {
	ACKNOWLEDGE_FRICTION,
	ConfirmTone,
	confirm,
} from '#lib/components/ui/modal/confirm.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import {
	environmentHref,
	projectHref,
} from '#lib/features/environments/lib/environment-routes.ts';
import BuildLogsSheet, {
	BUILD_LOGS_SHEET,
} from '#lib/features/logs/components/build-logs-sheet.svelte';
import SandboxEnvironmentModal from '#lib/features/sandboxes/components/sandbox-environment-modal.svelte';
import {
	confirmSandboxAction,
	type SandboxActionRequest,
} from '#lib/features/sandboxes/lib/sandbox-action-confirm.ts';
import {
	ACTION_REQUESTED_MESSAGES,
	deleteSandboxCopy,
	primaryLifecycleAction,
	type SandboxHeaderAction,
} from '#lib/features/sandboxes/lib/sandbox-detail-actions.ts';
import { sandboxPlace } from '#lib/features/sandboxes/lib/sandbox-environment.ts';
import { CHANGE_ENVIRONMENT_ACTION } from '#lib/features/sandboxes/lib/sandbox-list-actions.ts';
import {
	SandboxPage,
	sandboxPageHref,
} from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import {
	canDeleteSandbox,
	canRunSandboxLifecycleAction,
	isSandboxBuilding,
	pauseBlockedReason,
	SANDBOX_ACTION_PENDING_REASON,
	SANDBOX_CHANGING_REASON,
	SANDBOX_DELETE_PERMISSION_REASON,
} from '#lib/features/sandboxes/lib/sandbox-state.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import { SandboxRecovery } from '#lib/features/sandboxes/state/sandbox-recovery.svelte.ts';
import { SandboxStartFlow } from '#lib/features/sandboxes/state/sandbox-start-flow.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import AppWindowTerminal from '~icons/keyline-icons/app-window-terminal-two-tone';
import Archive from '~icons/keyline-icons/archive-two-tone';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import BinaryTree from '~icons/keyline-icons/binary-tree-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import DatabaseArrowUp from '~icons/keyline-icons/database-arrow-up-two-tone';
import Folder from '~icons/keyline-icons/folder-two-tone';
import GitFork from '~icons/keyline-icons/git-fork-two-tone';
import ImageArrowUp from '~icons/keyline-icons/image-arrow-up-two-tone';
import Maximize2 from '~icons/keyline-icons/maximize-2-two-tone';
import Pause from '~icons/keyline-icons/pause-two-tone';
import Play from '~icons/keyline-icons/play-two-tone';
import RotateCw from '~icons/keyline-icons/rotate-cw-two-tone';
import Scroll from '~icons/keyline-icons/scroll-two-tone';
import ServerIcon from '~icons/keyline-icons/server-two-tone';
import Square from '~icons/keyline-icons/square-two-tone';

export class SandboxDetailActions {
	readonly #detail = getSandboxDetail();
	readonly #lifecycle = createMutation(() =>
		sandboxActionMutationOptions(this.#detail.sandboxId)
	);

	readonly sandboxesHref = resolve(Path.SANDBOXES);
	readonly #sandboxesCrumb = {
		label: 'Sandboxes',
		href: this.sandboxesHref,
		icon: AppWindowTerminal,
	};
	readonly startFlow = new SandboxStartFlow();
	readonly recovery = new SandboxRecovery();
	readonly #removeMutation = createMutation(() =>
		deleteSandboxMutationOptions()
	);

	#buildLogsShown = $state(false);
	readonly building = $derived.by(() =>
		isSandboxBuilding(this.#detail.query.data?.state)
	);
	readonly #buildLogsQuery = createQuery(() => ({
		...sandboxBuildLogsQueryOptions(this.#detail.sandboxId, this.building),
		enabled: this.#buildLogsShown,
	}));

	readonly sandbox = $derived(this.#detail.query.data);
	readonly #place = $derived(this.sandbox ? sandboxPlace(this.sandbox) : null);
	readonly parentCrumbs = $derived.by((): readonly ResourceCrumb[] => {
		if (!this.#place) return [this.#sandboxesCrumb];
		const { project, environment } = this.#place;
		return [
			{
				label: project.name,
				href: projectHref(project.id),
				icon: Folder,
			},
			{
				label: environment.name,
				href: environmentHref(project.id, environment.id),
			},
		];
	});
	readonly back = $derived.by(() => {
		if (!this.#place) return this.#sandboxesCrumb;
		const { project, environment } = this.#place;
		return {
			label: environment.name,
			href: environmentHref(project.id, environment.id),
		};
	});
	readonly starting = $derived(
		this.startFlow.isStarting(this.#detail.sandboxId)
	);
	readonly deleteBlockedReason = $derived.by(() => {
		if (!this.#detail.canDelete) return SANDBOX_DELETE_PERMISSION_REASON;
		if (this.#detail.pending) return SANDBOX_ACTION_PENDING_REASON;
		return this.sandbox && canDeleteSandbox(this.sandbox)
			? null
			: SANDBOX_CHANGING_REASON;
	});
	readonly #primaryAction = $derived(
		this.sandbox && this.#detail.canWrite
			? primaryLifecycleAction(this.sandbox)
			: null
	);
	readonly headerActions = $derived.by((): HeaderAction[] => {
		const sandbox = this.sandbox;
		if (!sandbox) return [];
		const pending = this.#detail.pending;
		return [
			{
				id: 'stop',
				label: 'Stop',
				icon: Square,
				visible: this.#primaryAction === 'stop',
				disabled: pending,
				disabledReason: SANDBOX_ACTION_PENDING_REASON,
				onSelect: () => this.#confirmAction('stop', sandbox),
			},
			{
				id: 'recover',
				kind: 'primary',
				label: 'Recover',
				icon: RotateCw,
				visible: this.#primaryAction === 'recover',
				disabled: pending,
				disabledReason: SANDBOX_ACTION_PENDING_REASON,
				onSelect: this.#runAction('recover'),
			},
			{
				id: 'start',
				kind: 'primary',
				label: 'Start',
				icon: Play,
				visible: this.#primaryAction === 'start',
				disabled: pending || this.starting,
				disabledReason: SANDBOX_ACTION_PENDING_REASON,
				pending: this.starting,
				onSelect: this.start,
			},
		];
	});
	readonly moreActions = $derived.by((): ResourceRowAction[] => {
		const sandbox = this.sandbox;
		if (!sandbox) return [];
		const recovery = this.recovery;
		const canDelete = this.#detail.canDelete && canDeleteSandbox(sandbox);
		const pauseReason = this.#detail.pending
			? SANDBOX_ACTION_PENDING_REASON
			: pauseBlockedReason(sandbox);
		return [
			{
				label: 'Pause',
				icon: Pause,
				visible: this.#canRun(sandbox, 'pause'),
				disabled: pauseReason !== null,
				disabledReason: pauseReason ?? undefined,
				onSelect: this.#runAction('pause'),
			},
			{
				label: 'Create snapshot',
				icon: ImageArrowUp,
				visible: this.#detail.canWrite,
				disabled: recovery.snapshotBlockedReason !== null,
				disabledReason: recovery.snapshotBlockedReason ?? undefined,
				onSelect: () => recovery.openNamedAction('snapshot'),
			},
			{
				label: 'Fork',
				icon: GitFork,
				visible: this.#detail.canWrite,
				disabled: recovery.forkBlockedReason !== null,
				disabledReason: recovery.forkBlockedReason ?? undefined,
				onSelect: () => recovery.openNamedAction('fork'),
			},
			{
				label: 'Back up',
				icon: DatabaseArrowUp,
				visible: this.#detail.canWrite,
				disabled:
					recovery.backupBlockedReason !== null ||
					recovery.backupMutation.isPending,
				disabledReason: recovery.backupBlockedReason ?? undefined,
				onSelect: () => recovery.backupMutation.mutate(),
			},
			{
				label: 'Resize',
				icon: Maximize2,
				visible: this.#detail.canWrite,
				onSelect: () => this.#openPage(SandboxPage.Resources),
			},
			{
				label: 'Move to another machine',
				icon: ServerIcon,
				visible: this.#detail.canWrite,
				onSelect: () => this.#openPage(SandboxPage.Placement),
			},
			{
				...CHANGE_ENVIRONMENT_ACTION,
				visible: this.#detail.canChangeEnvironment,
				onSelect: this.openEnvironment,
			},
			{
				label: 'Archive',
				icon: Archive,
				visible: this.#canRun(sandbox, 'archive'),
				disabled: this.#detail.pending,
				disabledReason: SANDBOX_ACTION_PENDING_REASON,
				onSelect: () => this.#confirmAction('archive', sandbox),
			},
			{
				label: 'Fork tree',
				icon: BinaryTree,
				separated: true,
				onSelect: recovery.openForkTree,
			},
			{
				label: 'Build logs',
				icon: Scroll,
				visible: Boolean(sandbox.buildInfo?.snapshotRef),
				onSelect: () => void this.#openBuildLogs(sandbox),
			},
			{
				label: 'Copy ID',
				icon: Copy,
				onSelect: () => void copyWithToast(sandbox.id, 'sandbox ID'),
			},
			{
				label: 'Delete',
				icon: Bin2,
				destructive: true,
				visible: canDelete,
				disabled: this.#detail.pending,
				disabledReason: SANDBOX_ACTION_PENDING_REASON,
				onSelect: () => void this.confirmDelete(),
			},
			{
				label: 'Delete sandbox and forks',
				icon: Bin2,
				destructive: true,
				visible: canDelete && this.#detail.liveForkCount > 0,
				disabled: this.#detail.pending,
				disabledReason: SANDBOX_ACTION_PENDING_REASON,
				onSelect: () => void recovery.recursiveDelete.open(),
			},
		];
	});

	openEnvironment = (): void => {
		const sandbox = this.sandbox;
		if (sandbox) void modals.open(SandboxEnvironmentModal, { sandbox });
	};

	start = (): void => {
		this.startFlow.start(this.#detail.sandboxId);
	};

	confirmDelete = async (): Promise<void> => {
		const sandbox = this.sandbox;
		if (!sandbox) return;
		const deleted = await confirm({
			...deleteSandboxCopy(sandbox),
			tone: ConfirmTone.Danger,
			friction: ACKNOWLEDGE_FRICTION,
			action: () => this.#removeMutation.mutateAsync(sandbox),
		});
		if (!deleted) return;
		toast.success(`Deleted ${sandbox.name}`);
		void goto(this.sandboxesHref);
	};

	#runConfirmed = async ({
		action,
		stop,
	}: SandboxActionRequest): Promise<() => void> => {
		if (action === 'delete' || action === 'start') return () => undefined;
		await this.#lifecycle.mutateAsync({ action, stop });
		return () => toast.success(ACTION_REQUESTED_MESSAGES[action]);
	};

	async #openBuildLogs(sandbox: Sandbox): Promise<void> {
		this.#buildLogsShown = true;
		await modals.open(
			BuildLogsSheet,
			{
				title: `Build logs of ${sandbox.name}`,
				filename: `${sandbox.name}-build.log`,
				query: this.#buildLogsQuery,
				building: () => this.building,
			},
			BUILD_LOGS_SHEET
		);
		this.#buildLogsShown = false;
	}

	#openPage(target: SandboxPage): void {
		void goto(sandboxPageHref(this.#detail.sandboxId, target));
	}

	#canRun(target: Sandbox, action: SandboxLifecycleAction): boolean {
		return (
			this.#detail.canWrite && canRunSandboxLifecycleAction(target, action)
		);
	}

	#runAction(action: SandboxHeaderAction): () => void {
		return () =>
			this.#lifecycle.mutate(
				{ action },
				{
					onSuccess: () => toast.success(ACTION_REQUESTED_MESSAGES[action]),
				}
			);
	}

	#confirmAction(action: 'archive' | 'stop', target: Sandbox): void {
		confirmSandboxAction({ action, targets: [target] }, this.#runConfirmed);
	}
}

export const [getSandboxDetailActions, setSandboxDetailActions] =
	createContext<SandboxDetailActions>();
