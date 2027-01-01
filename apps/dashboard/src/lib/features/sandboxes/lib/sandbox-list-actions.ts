/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type SandboxListItem, WorkloadState } from '@snapflow/api-client';
import type {
	SandboxBulkAction,
	SandboxLifecycleAction,
} from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import type { ResourceActionPermissions } from '#lib/features/organizations/lib/organization-permission.ts';
import { pluralize } from '#lib/utils/text.ts';
import Archive from '~icons/keyline-icons/archive-two-tone';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import FolderArrowRight from '~icons/keyline-icons/folder-arrow-right-two-tone';
import Pause from '~icons/keyline-icons/pause-two-tone';
import Play from '~icons/keyline-icons/play-two-tone';
import RotateCcw from '~icons/keyline-icons/rotate-ccw-two-tone';
import Square from '~icons/keyline-icons/square-two-tone';
import {
	canDeleteSandbox,
	canRunSandboxLifecycleAction,
	pauseBlockedReason,
} from './sandbox-state.ts';

export const CHANGE_ENVIRONMENT_ACTION = {
	icon: FolderArrowRight,
	label: 'Change environment',
} as const;

export const BULK_LIFECYCLE_ACTIONS = [
	'start',
	'pause',
	'stop',
	'archive',
	'recover',
] as const satisfies readonly SandboxLifecycleAction[];

export const CONFIRMED_LIFECYCLE_ACTIONS: ReadonlySet<SandboxLifecycleAction> =
	new Set(['stop', 'archive']);

interface SandboxActionCopy {
	label: string;
	doneLabel: string;
	icon: IconComponent;
	consequence?: string;
}

export const SANDBOX_ACTION_COPY: Record<SandboxBulkAction, SandboxActionCopy> =
	{
		start: {
			label: 'Start',
			doneLabel: 'Started',
			icon: Play,
		},
		pause: {
			label: 'Pause',
			doneLabel: 'Paused',
			icon: Pause,
		},
		stop: {
			label: 'Stop',
			doneLabel: 'Stopped',
			icon: Square,
			consequence:
				'Running processes end. Temporary sandboxes are deleted when they stop.',
		},
		archive: {
			label: 'Archive',
			doneLabel: 'Archived',
			icon: Archive,
			consequence:
				'Its disk moves to Snapflow storage, so the next start takes longer.',
		},
		recover: {
			label: 'Recover',
			doneLabel: 'Recovered',
			icon: RotateCcw,
		},
		delete: {
			label: 'Delete',
			doneLabel: 'Deleted',
			icon: Bin2,
		},
	};

export function sandboxCountLabel(count: number): string {
	return pluralize(count, 'sandbox', 'sandboxes');
}

export function selectionActionLabel(
	action: SandboxBulkAction,
	count: number
): string {
	const { label } = SANDBOX_ACTION_COPY[action];
	return count <= 1 ? label : `${label} ${sandboxCountLabel(count)}`;
}

export function bulkResultMessage(
	action: SandboxBulkAction,
	succeeded: number
): string {
	return `${SANDBOX_ACTION_COPY[action].doneLabel} ${sandboxCountLabel(succeeded)}`;
}

export function canRunFromList(
	sandbox: SandboxListItem,
	action: SandboxLifecycleAction
): boolean {
	return (
		canRunSandboxLifecycleAction(sandbox, action) &&
		(action !== 'pause' || pauseBlockedReason(sandbox) === null)
	);
}

export function visibleLifecycleActions(
	sandbox: SandboxListItem
): SandboxLifecycleAction[] {
	if (canRunSandboxLifecycleAction(sandbox, 'recover')) return ['recover'];
	const actions: SandboxLifecycleAction[] = [];
	if (canRunSandboxLifecycleAction(sandbox, 'start')) actions.push('start');
	else if (sandbox.state === WorkloadState.Started) {
		if (canRunFromList(sandbox, 'pause')) actions.push('pause');
		actions.push('stop');
	} else if (sandbox.state === WorkloadState.MachineUnavailable) {
		actions.push('stop');
	}
	if (canRunSandboxLifecycleAction(sandbox, 'archive')) actions.push('archive');
	return actions;
}

interface SandboxRowActionHandlers {
	onAction: (action: SandboxLifecycleAction) => void;
	onChangeEnvironment?: () => void;
	onCopyId: () => void;
	onDelete: () => void;
}

export function sandboxRowActions(
	sandbox: SandboxListItem,
	permissions: ResourceActionPermissions,
	{
		onAction,
		onChangeEnvironment,
		onCopyId,
		onDelete,
	}: SandboxRowActionHandlers
): ResourceRowAction[] {
	const lifecycle = permissions.canWrite
		? visibleLifecycleActions(sandbox).map((action) => ({
				icon: SANDBOX_ACTION_COPY[action].icon,
				label: SANDBOX_ACTION_COPY[action].label,
				onSelect: () => onAction(action),
			}))
		: [];
	return [
		...lifecycle,
		...(onChangeEnvironment
			? [{ ...CHANGE_ENVIRONMENT_ACTION, onSelect: onChangeEnvironment }]
			: []),
		{ icon: Copy, label: 'Copy ID', onSelect: onCopyId },
		{
			icon: Bin2,
			label: 'Delete',
			onSelect: onDelete,
			separated: true,
			visible: permissions.canDelete && canDeleteSandbox(sandbox),
		},
	];
}

interface SandboxSelectionActionHandlers {
	onAction: (action: SandboxLifecycleAction) => void;
	onDelete: () => void;
}

export function sandboxSelectionActions(
	counts: Readonly<Record<SandboxBulkAction, number>>,
	permissions: ResourceActionPermissions,
	{ onAction, onDelete }: SandboxSelectionActionHandlers
): ResourceRowAction[] {
	const lifecycle = permissions.canWrite
		? BULK_LIFECYCLE_ACTIONS.filter((action) => counts[action] > 0).map(
				(action) => ({
					icon: SANDBOX_ACTION_COPY[action].icon,
					label: selectionActionLabel(action, counts[action]),
					onSelect: () => onAction(action),
				})
			)
		: [];
	return [
		...lifecycle,
		{
			icon: Bin2,
			label: selectionActionLabel('delete', counts.delete),
			onSelect: onDelete,
			separated: true,
			visible: permissions.canDelete && counts.delete > 0,
		},
	];
}
