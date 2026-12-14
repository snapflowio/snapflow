/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type TemplateDeployment,
	TemplateDeploymentFailure,
	TemplateDeploymentPhase,
} from '@snapflow/api-client';
import { TEMPLATE_VERSION_HASH_LENGTH } from '@snapflow/schemas/template/constants/template.constants';
import type {
	StatusRingShape,
	StatusRingTone,
} from '#lib/components/ui/status/status-ring.svelte';

export const DEPLOYMENT_PHASE_LABEL = {
	[TemplateDeploymentPhase.Provisioning]: 'Provisioning',
	[TemplateDeploymentPhase.Starting]: 'Starting',
	[TemplateDeploymentPhase.Ready]: 'Ready',
	[TemplateDeploymentPhase.Unreachable]: 'Unreachable',
	[TemplateDeploymentPhase.Stopped]: 'Stopped',
	[TemplateDeploymentPhase.Respecifying]: 'Applying changes',
	[TemplateDeploymentPhase.RespecFailed]: 'Change failed',
	[TemplateDeploymentPhase.Failed]: 'Failed',
	[TemplateDeploymentPhase.Deleting]: 'Deleting',
} as const satisfies Record<TemplateDeploymentPhase, string>;

export const DEPLOYMENT_PHASE_BADGE_STATE = {
	[TemplateDeploymentPhase.Provisioning]: 'creating',
	[TemplateDeploymentPhase.Starting]: 'starting',
	[TemplateDeploymentPhase.Ready]: 'ready',
	[TemplateDeploymentPhase.Unreachable]: 'needs_response',
	[TemplateDeploymentPhase.Stopped]: 'stopped',
	[TemplateDeploymentPhase.Respecifying]: 'pending',
	[TemplateDeploymentPhase.RespecFailed]: 'failed',
	[TemplateDeploymentPhase.Failed]: 'failed',
	[TemplateDeploymentPhase.Deleting]: 'deleting',
} as const satisfies Record<TemplateDeploymentPhase, string>;

const FAILURE_GUIDANCE = {
	[TemplateDeploymentFailure.SandboxFailed]:
		'The sandbox could not start. Check the logs, then retry.',
	[TemplateDeploymentFailure.SandboxDeleted]:
		'The sandbox behind this app was deleted. Delete the deployment and deploy again.',
	[TemplateDeploymentFailure.WorkloadFailed]:
		'The app exited with an error. Check the logs for the exit reason, then retry.',
	[TemplateDeploymentFailure.RestartLimitReached]:
		'The app kept crashing, so Snapflow stopped restarting it. Check the logs, then retry.',
	[TemplateDeploymentFailure.BackupFailed]:
		'The backup before the change failed, so nothing was changed. Retry when the volume is healthy.',
	[TemplateDeploymentFailure.RespecFailed]:
		'The change could not be applied. Retry, or roll back to the previous version.',
} as const satisfies Record<TemplateDeploymentFailure, string>;

export const DEPLOYMENT_PROGRESS_STEPS = [
	{
		phase: TemplateDeploymentPhase.Provisioning,
		title: 'Provisioning',
		description:
			'Placing the app on a machine, which downloads its image and prepares its volumes.',
	},
	{
		phase: TemplateDeploymentPhase.Starting,
		title: 'Starting',
		description: 'The app is booting and running its readiness check.',
	},
	{
		phase: TemplateDeploymentPhase.Ready,
		title: 'Ready',
		description: 'The app answers from the internet.',
	},
] as const;

export type DeploymentStepStatus = 'done' | 'current' | 'waiting' | 'failed';

export const DEPLOYMENT_STEP_RING = {
	done: { shape: 'check', tone: 'success', live: false },
	current: { shape: 'half', tone: 'neutral', live: true },
	waiting: { shape: 'empty', tone: 'neutral', live: false },
	failed: { shape: 'cross', tone: 'error', live: false },
} as const satisfies Record<
	DeploymentStepStatus,
	{ shape: StatusRingShape; tone: StatusRingTone; live: boolean }
>;

const STEP_INDEX: Partial<Record<TemplateDeploymentPhase, number>> = {
	[TemplateDeploymentPhase.Provisioning]: 0,
	[TemplateDeploymentPhase.Starting]: 1,
	[TemplateDeploymentPhase.Respecifying]: 1,
	[TemplateDeploymentPhase.Ready]: DEPLOYMENT_PROGRESS_STEPS.length,
};

const CHANGEABLE_PHASES: ReadonlySet<TemplateDeploymentPhase> = new Set([
	TemplateDeploymentPhase.Ready,
	TemplateDeploymentPhase.Unreachable,
	TemplateDeploymentPhase.Stopped,
	TemplateDeploymentPhase.Failed,
	TemplateDeploymentPhase.RespecFailed,
]);

const FAILED_PHASES: ReadonlySet<TemplateDeploymentPhase> = new Set([
	TemplateDeploymentPhase.Failed,
	TemplateDeploymentPhase.RespecFailed,
]);

export function deploymentStepStatuses(
	phase: TemplateDeploymentPhase
): DeploymentStepStatus[] {
	const failedAt = FAILED_PHASES.has(phase)
		? DEPLOYMENT_PROGRESS_STEPS.length - 1
		: undefined;
	const current = STEP_INDEX[phase];
	return DEPLOYMENT_PROGRESS_STEPS.map((_, index) => {
		if (failedAt !== undefined) return index === failedAt ? 'failed' : 'done';
		if (current === undefined) return 'done';
		if (index < current) return 'done';
		return index === current ? 'current' : 'waiting';
	});
}

export function showsDeploymentProgress(
	phase: TemplateDeploymentPhase
): boolean {
	return (
		phase !== TemplateDeploymentPhase.Ready && STEP_INDEX[phase] !== undefined
	);
}

export function canChangeDeployment(deployment: TemplateDeployment): boolean {
	return CHANGEABLE_PHASES.has(deployment.phase);
}

export function canRetryDeployment(deployment: TemplateDeployment): boolean {
	return FAILED_PHASES.has(deployment.phase);
}

export function deploymentFailureGuidance(
	deployment: TemplateDeployment
): string | null {
	return deployment.errorCode ? FAILURE_GUIDANCE[deployment.errorCode] : null;
}

function appVersionOf(versionKey: string): string {
	return versionKey.slice(0, -(TEMPLATE_VERSION_HASH_LENGTH + 1));
}

export function deploymentUpgradeLabel(
	deployment: TemplateDeployment
): string | null {
	const target = deployment.deployableVersionKey;
	if (target === null || target === deployment.versionKey) return null;
	const app = appVersionOf(target);
	return app === appVersionOf(deployment.versionKey)
		? 'Maintenance update'
		: `App update to ${app}`;
}
