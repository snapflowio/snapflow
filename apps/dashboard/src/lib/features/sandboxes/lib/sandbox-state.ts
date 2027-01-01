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
	MachineRuntimeFeature,
	type Sandbox,
	WorkloadDesiredState,
	WorkloadMode,
	WorkloadState,
} from '@snapflow/api-client';
import type { SandboxLifecycleAction } from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import { DurationStyle, formatDuration } from '#lib/utils/format.ts';

type SandboxLifecycleView = Pick<Sandbox, 'recoverable' | 'state'>;

const DELETE_BLOCKED_STATES = new Set<WorkloadState>([
	WorkloadState.Archiving,
	WorkloadState.BuildingSnapshot,
	WorkloadState.Creating,
	WorkloadState.Destroying,
	WorkloadState.Forking,
	WorkloadState.Pausing,
	WorkloadState.Resizing,
	WorkloadState.Restoring,
	WorkloadState.Resuming,
	WorkloadState.Snapshotting,
	WorkloadState.Starting,
	WorkloadState.Stopping,
]);

const DEFAULT_IMAGE_LABEL = 'Default image';
const CUSTOM_IMAGE_LABEL = 'Custom image';

export function sandboxSourceLabel({
	buildInfo,
	snapshot,
}: Pick<Sandbox, 'buildInfo' | 'snapshot'>): string {
	return snapshot ?? (buildInfo ? CUSTOM_IMAGE_LABEL : DEFAULT_IMAGE_LABEL);
}

export function isSandboxInteractive(sandbox: Pick<Sandbox, 'state'>): boolean {
	return sandbox.state === WorkloadState.Started;
}

export function canResizeSandbox(sandbox: Pick<Sandbox, 'state'>): boolean {
	return sandbox.state === WorkloadState.Stopped;
}

function canMoveSandbox(sandbox: Pick<Sandbox, 'state'>): boolean {
	return (
		sandbox.state === WorkloadState.Stopped ||
		sandbox.state === WorkloadState.Archived
	);
}

function canUpdateSandboxNetworkPolicy(
	sandbox: Pick<Sandbox, 'state'>
): boolean {
	return sandbox.state === WorkloadState.Started;
}

export function canCreateSandboxSnapshot(
	sandbox: Pick<Sandbox, 'state'>
): boolean {
	return sandbox.state === WorkloadState.Stopped;
}

export function canCreateSandboxBackup(
	sandbox: Pick<Sandbox, 'mode' | 'state'>
): boolean {
	return (
		sandbox.mode === WorkloadMode.Standard &&
		(sandbox.state === WorkloadState.Started ||
			sandbox.state === WorkloadState.Stopped)
	);
}

export const SANDBOX_ACTION_PENDING_REASON =
	'Wait for the current sandbox action to finish';
export const SANDBOX_CHANGING_REASON =
	'Wait until the sandbox has finished changing its state';
export const SANDBOX_DELETE_PERMISSION_REASON =
	'You need permission to delete sandboxes in this organization';
export const SECRET_USE_PERMISSION_REASON =
	'You need permission to use secrets and change sandboxes in this organization';
export const SANDBOX_WRITE_PERMISSION_REASON =
	'You need permission to change sandboxes in this organization';

export function resizeBlockedReason(
	sandbox: Pick<Sandbox, 'state'>
): string | null {
	return canResizeSandbox(sandbox) ? null : 'Stop the sandbox to resize it';
}

export function moveBlockedReason(
	sandbox: Pick<Sandbox, 'state'>
): string | null {
	return canMoveSandbox(sandbox) ? null : 'Stop the sandbox to move it';
}

export function networkPolicyBlockedReason(
	sandbox: Pick<Sandbox, 'state'>
): string | null {
	return canUpdateSandboxNetworkPolicy(sandbox)
		? null
		: 'Start the sandbox to change its outbound access';
}

export function snapshotBlockedReason(
	sandbox: Pick<Sandbox, 'state'>
): string | null {
	return canCreateSandboxSnapshot(sandbox)
		? null
		: 'Stop the sandbox to take a snapshot';
}

function machineBlockedReason(
	machineRuntime: Sandbox['machineRuntime'],
	feature: MachineRuntimeFeature,
	action: 'forked' | 'paused'
): string | null {
	if (!machineRuntime || machineRuntime.features.includes(feature)) return null;
	return machineRuntime.containerIsolation
		? `A sandbox on a machine with container isolation can't be ${action}`
		: `A sandbox on this machine can't be ${action}`;
}

export function forkBlockedReason({
	gpu,
	machineRuntime,
	state,
	usesSecrets,
	volumes = [],
}: Pick<
	Sandbox,
	'gpu' | 'machineRuntime' | 'state' | 'usesSecrets' | 'volumes'
>): string | null {
	if (volumes.length > 0) return "A sandbox with volumes can't be forked";
	if (gpu > 0) return "A sandbox with a GPU can't be forked";
	const machineReason = machineBlockedReason(
		machineRuntime,
		MachineRuntimeFeature.Fork,
		'forked'
	);
	if (machineReason) return machineReason;
	if (usesSecrets) {
		return state === WorkloadState.Stopped
			? null
			: 'Stop the sandbox to fork it, because it uses secrets';
	}
	return state === WorkloadState.Started
		? null
		: 'Start the sandbox to fork it';
}

export function pauseBlockedReason({
	gpu,
	machineRuntime,
	usesSecrets,
}: Pick<Sandbox, 'gpu' | 'machineRuntime' | 'usesSecrets'>): string | null {
	if (usesSecrets) return "A sandbox that uses secrets can't be paused";
	if (gpu > 0) return "A sandbox with a GPU can't be paused";
	return machineBlockedReason(
		machineRuntime,
		MachineRuntimeFeature.Checkpoint,
		'paused'
	);
}

export function backupBlockedReason(
	sandbox: Pick<Sandbox, 'mode' | 'state'>
): string | null {
	if (canCreateSandboxBackup(sandbox)) return null;
	return sandbox.mode === WorkloadMode.Standard
		? 'Start or stop the sandbox to back it up'
		: 'Temporary sandboxes are not backed up';
}

export function canRunSandboxLifecycleAction(
	sandbox: SandboxLifecycleView,
	action: SandboxLifecycleAction
): boolean {
	switch (action) {
		case 'archive':
			return sandbox.state === WorkloadState.Stopped;
		case 'pause':
			return sandbox.state === WorkloadState.Started;
		case 'recover':
			return (
				sandbox.state === WorkloadState.Error && sandbox.recoverable === true
			);
		case 'start':
			return (
				sandbox.state === WorkloadState.Archived ||
				sandbox.state === WorkloadState.Paused ||
				sandbox.state === WorkloadState.Stopped
			);
		case 'stop':
			return (
				sandbox.state === WorkloadState.MachineUnavailable ||
				sandbox.state === WorkloadState.Paused ||
				sandbox.state === WorkloadState.Started
			);
	}
}

export const MACHINE_UNAVAILABLE_NOTICE = {
	title: 'Machine unavailable',
	description:
		'The machine running this sandbox stopped responding. While it is offline the sandbox is not billed and does not count toward your limits. If the machine comes back, the sandbox resumes where it left off; if not, work since the last backup is lost. Stop it to keep it stopped when the machine comes back, or delete it and create a replacement.',
} as const;

export function canDeleteSandbox(sandbox: Pick<Sandbox, 'state'>): boolean {
	return (
		sandbox.state !== undefined && !DELETE_BLOCKED_STATES.has(sandbox.state)
	);
}

const SANDBOX_STATE_LABELS: Record<WorkloadState, string> = {
	[WorkloadState.Creating]: 'Creating',
	[WorkloadState.Restoring]: 'Restoring',
	[WorkloadState.Destroyed]: 'Destroyed',
	[WorkloadState.Destroying]: 'Destroying',
	[WorkloadState.Started]: 'Running',
	[WorkloadState.Stopped]: 'Stopped',
	[WorkloadState.Starting]: 'Starting',
	[WorkloadState.Stopping]: 'Stopping',
	[WorkloadState.Error]: 'Error',
	[WorkloadState.BuildFailed]: 'Build failed',
	[WorkloadState.PendingBuild]: 'Pending build',
	[WorkloadState.PendingPlacement]: 'Waiting for a machine',
	[WorkloadState.BuildingSnapshot]: 'Building snapshot',
	[WorkloadState.Unknown]: 'Unknown',
	[WorkloadState.Archived]: 'Archived',
	[WorkloadState.Archiving]: 'Archiving',
	[WorkloadState.Resizing]: 'Resizing',
	[WorkloadState.Snapshotting]: 'Snapshotting',
	[WorkloadState.Forking]: 'Forking',
	[WorkloadState.Pausing]: 'Pausing',
	[WorkloadState.Paused]: 'Paused',
	[WorkloadState.Resuming]: 'Resuming',
	[WorkloadState.MachineUnavailable]: 'Machine unavailable',
};

const SANDBOX_DESIRED_STATE_LABELS: Record<WorkloadDesiredState, string> = {
	[WorkloadDesiredState.Destroyed]: 'Destroyed',
	[WorkloadDesiredState.Started]: 'Running',
	[WorkloadDesiredState.Stopped]: 'Stopped',
	[WorkloadDesiredState.Archived]: 'Archived',
	[WorkloadDesiredState.Paused]: 'Paused',
};

const TRANSITIONAL_STATES = new Set<WorkloadState>([
	WorkloadState.Creating,
	WorkloadState.Restoring,
	WorkloadState.Starting,
	WorkloadState.Resuming,
	WorkloadState.PendingBuild,
	WorkloadState.PendingPlacement,
	WorkloadState.BuildingSnapshot,
]);

const BUILDING_STATES: ReadonlySet<WorkloadState | undefined> = new Set([
	WorkloadState.PendingBuild,
	WorkloadState.BuildingSnapshot,
]);

export function isSandboxBuilding(state: WorkloadState | undefined): boolean {
	return BUILDING_STATES.has(state);
}

export function sandboxStateLabel(state: WorkloadState | undefined): string {
	return SANDBOX_STATE_LABELS[state ?? WorkloadState.Unknown];
}

export function sandboxDesiredStateLabel(
	state: WorkloadDesiredState | undefined
): string {
	return state === undefined
		? SANDBOX_STATE_LABELS[WorkloadState.Unknown]
		: SANDBOX_DESIRED_STATE_LABELS[state];
}

export function isSandboxBecomingReady(
	sandbox: Pick<Sandbox, 'state'>
): boolean {
	return sandbox.state !== undefined && TRANSITIONAL_STATES.has(sandbox.state);
}

export function formatExpectedStart(seconds: number): string {
	return `About ${formatDuration(seconds, DurationStyle.Compact)}`;
}

const BACKUP_STATE_LABELS: Record<BackupState, string> = {
	[BackupState.None]: 'None',
	[BackupState.Pending]: 'Pending',
	[BackupState.InProgress]: 'In progress',
	[BackupState.Completed]: 'Completed',
	[BackupState.Error]: 'Error',
};

export function backupStateLabel(state: BackupState | undefined): string {
	return BACKUP_STATE_LABELS[state ?? BackupState.None];
}
