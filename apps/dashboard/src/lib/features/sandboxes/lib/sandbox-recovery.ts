/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BackupState,
	type Sandbox,
	WorkloadDesiredState,
	WorkloadState,
} from '@snapflow/api-client';
import { displayName } from '@snapflow/schemas/common/fields/string.field';
import { snapshotName } from '@snapflow/schemas/snapshot/fields/snapshot-name.field';
import * as z from 'zod';
import { addFieldIssue } from '#lib/components/form/field-issues.ts';
import type {
	StatusRingShape,
	StatusRingTone,
} from '#lib/components/ui/status/status-ring.svelte';
import { backupStateLabel } from './sandbox-state.ts';

export type NamedRecoveryAction = 'fork' | 'snapshot';

export function liveForks(forks: readonly Sandbox[]): Sandbox[] {
	return forks.filter(
		(fork) => fork.desiredState !== WorkloadDesiredState.Destroyed
	);
}

export const NAMED_ACTION_COPY = {
	fork: { title: 'Fork sandbox', label: 'Fork sandbox' },
	snapshot: {
		title: 'Create snapshot',
		label: 'Create snapshot',
	},
} as const satisfies Record<
	NamedRecoveryAction,
	{ title: string; label: string }
>;

export const namedRecoverySchema = z
	.object({
		action: z.enum(['fork', 'snapshot']),
		name: z.string(),
	})
	.superRefine((value, context) => {
		addFieldIssue(
			context,
			'name',
			value.action === 'snapshot' ? snapshotName : displayName,
			value.name
		);
	});

export type RecoveryRowKind = 'Parent' | 'Deleted parent' | 'Fork';

export interface RecoveryRow {
	sandbox: Sandbox;
	kind: RecoveryRowKind;
	deleted: boolean;
}

interface SandboxLineage {
	ancestors: readonly Sandbox[];
	forks: readonly Sandbox[];
}

function createdTime(sandbox: Sandbox): number {
	return sandbox.createdAt ? new Date(sandbox.createdAt).getTime() : 0;
}

function parentRow(sandbox: Sandbox): RecoveryRow {
	const deleted = sandbox.state === WorkloadState.Destroyed;
	return { sandbox, kind: deleted ? 'Deleted parent' : 'Parent', deleted };
}

export function recoveryRows({
	ancestors,
	forks,
}: SandboxLineage): RecoveryRow[] {
	return [
		...ancestors.map(parentRow),
		...forks.map(
			(sandbox): RecoveryRow => ({ sandbox, kind: 'Fork', deleted: false })
		),
	].sort(
		(left, right) => createdTime(right.sandbox) - createdTime(left.sandbox)
	);
}

interface BackupStatus {
	label: string;
	shape: StatusRingShape;
	tone: StatusRingTone;
}

const BACKUP_STATUS: Record<BackupState, Omit<BackupStatus, 'label'>> = {
	[BackupState.None]: { shape: 'empty', tone: 'neutral' },
	[BackupState.Pending]: { shape: 'dashed', tone: 'neutral' },
	[BackupState.InProgress]: { shape: 'half', tone: 'neutral' },
	[BackupState.Completed]: { shape: 'check', tone: 'success' },
	[BackupState.Error]: { shape: 'cross', tone: 'error' },
};

export function backupStatus(
	sandbox: Pick<Sandbox, 'backupState'>
): BackupStatus {
	const state = sandbox.backupState ?? BackupState.None;
	return { ...BACKUP_STATUS[state], label: backupStateLabel(state) };
}
