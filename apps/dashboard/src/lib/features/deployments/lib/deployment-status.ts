/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Deployment,
	DeploymentKind,
	DeploymentStatus,
	DeploymentTrigger,
	type Rollback,
	RollbackState,
} from '@snapflow/api-client';
import {
	MILLISECONDS_PER_MINUTE,
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import * as z from 'zod';
import type { BadgeVariant } from '#lib/components/ui/badge.svelte';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';
import { DurationStyle, formatDuration } from '#lib/utils/format.ts';
import { sentenceCase } from '#lib/utils/text.ts';

export const DEPLOYMENT_PANEL_PARAM = 'deployment';
const LONG_DEPLOYMENT_MINUTES = 10;
export const RECENT_DEPLOYMENTS_LIMIT = 5;
export const DEPLOYMENT_SEARCH_PLACEHOLDER = 'Search deployments';

const DEPLOYMENT_STATUS_BADGE: Readonly<
	Record<DeploymentStatus, BadgeVariant>
> = {
	[DeploymentStatus.Queued]: 'neutral',
	[DeploymentStatus.Running]: 'warning',
	[DeploymentStatus.Done]: 'success',
	[DeploymentStatus.Error]: 'error',
	[DeploymentStatus.Cancelled]: 'outline',
};

const ACTIVE_STATUSES: ReadonlySet<DeploymentStatus> = new Set([
	DeploymentStatus.Queued,
	DeploymentStatus.Running,
]);

export const DEPLOYMENT_STATUS_OPTIONS = Object.values(DeploymentStatus).map(
	(status) => ({ value: status, label: sentenceCase(status) })
);

export const DEPLOYMENT_KIND_OPTIONS = Object.values(DeploymentKind).map(
	(kind) => ({ value: kind, label: sentenceCase(kind) })
);

export function deploymentStatusBadge(status: DeploymentStatus): BadgeVariant {
	return DEPLOYMENT_STATUS_BADGE[status];
}

export function deploymentOriginLabel({
	trigger,
	triggeredBy,
}: Pick<Deployment, 'trigger' | 'triggeredBy'>): string | null {
	switch (trigger) {
		case DeploymentTrigger.GitProvider:
		case DeploymentTrigger.DeployWebhook:
			return triggeredBy ? `Pushed by ${triggeredBy}` : 'Webhook';
		case DeploymentTrigger.System:
			return 'Automatic';
		case DeploymentTrigger.Api:
			return triggeredBy ? `API key ${triggeredBy}` : 'API';
		case DeploymentTrigger.Manual:
			return 'Manual';
		case null:
			return null;
	}
}

export function isDeploymentActive({
	status,
}: Pick<Deployment, 'status'>): boolean {
	return ACTIVE_STATUSES.has(status);
}

export function canCancelDeployment({
	status,
}: Pick<Deployment, 'status'>): boolean {
	return status === DeploymentStatus.Queued;
}

export function canKillDeployment({
	status,
}: Pick<Deployment, 'status'>): boolean {
	return status === DeploymentStatus.Running;
}

export const deploymentsSearchSchema = z.object({
	search: z.string().catch(''),
	status: z.enum(DeploymentStatus).optional().catch(undefined),
	kind: z.enum(DeploymentKind).optional().catch(undefined),
});

export function deleteDeploymentCopy(deployment: Deployment): ConfirmCopy {
	return {
		title: 'Delete deployment',
		text: [
			'Delete the deployment ',
			{ text: deployment.title, bold: true },
			' and its logs? ',
			{ text: 'This action cannot be undone.', error: true },
		],
		confirmLabel: 'Delete deployment',
	};
}

export function killDeploymentCopy(deployment: Deployment): ConfirmCopy {
	return {
		title: 'Kill deployment',
		text: [
			'Stop the running deployment ',
			{ text: deployment.title, bold: true },
			'? ',
			{ text: 'Its unfinished work is lost.', error: true },
		],
		confirmLabel: 'Kill deployment',
	};
}

export function clearDeploymentsCopy(serviceName: string): ConfirmCopy {
	return {
		title: 'Clear deployments',
		text: [
			'Delete every finished deployment of ',
			{ text: serviceName, bold: true },
			' with its logs? ',
			{ text: 'This action cannot be undone.', error: true },
		],
		confirmLabel: 'Clear deployments',
	};
}

export function rollbackDeploymentCopy(deployment: Deployment): ConfirmCopy {
	return {
		title: 'Rollback to this deployment',
		text: [
			'Are you sure you want to rollback to ',
			{ text: deployment.title, bold: true },
			'? Please wait a few seconds while the image is pulled from the registry. Your service should be running shortly.',
		],
		confirmLabel: 'Rollback',
	};
}

export function rollbackVersionCopy(rollback: Rollback): ConfirmCopy {
	return {
		title: 'Rollback to this version',
		text: [
			'Are you sure you want to rollback to ',
			{
				text: `version ${rollback.version}`,
				bold: true,
			},
			'? Please wait a few seconds while the image is pulled from the registry. Your service should be running shortly.',
		],
		confirmLabel: 'Rollback',
	};
}

export const ROLLBACK_COPY_BADGE: Readonly<
	Record<
		RollbackState,
		{ label: string; variant: BadgeVariant; info: string | undefined }
	>
> = {
	[RollbackState.Copying]: {
		label: 'Copying',
		variant: 'neutral',
		info: 'The image is being copied to the platform registry. Until then a rollback uses the registry it came from.',
	},
	[RollbackState.Ready]: {
		label: 'Stored',
		variant: 'success',
		info: undefined,
	},
	[RollbackState.Failed]: {
		label: 'Not copied',
		variant: 'warning',
		info: 'The image could not be copied to the platform registry. A rollback uses the registry it came from.',
	},
};

export function canRollbackDeployment({
	status,
}: Pick<Deployment, 'status'>): boolean {
	return status === DeploymentStatus.Done;
}

type DeploymentTiming = Pick<Deployment, 'startedAt' | 'finishedAt'>;

export function deploymentStatusLabel(status: DeploymentStatus): string {
	return sentenceCase(status);
}

export function deploymentKindLabel(kind: DeploymentKind): string {
	return sentenceCase(kind);
}

export function deploymentDurationLabel(
	{ startedAt, finishedAt }: DeploymentTiming,
	now: number
): string | null {
	if (!startedAt) return null;
	const end = finishedAt ? new Date(finishedAt).getTime() : now;
	return formatDuration(
		(end - new Date(startedAt).getTime()) / MILLISECONDS_PER_SECOND,
		DurationStyle.Compact
	);
}

export function longDeploymentDuration(
	{ status, startedAt }: Pick<Deployment, 'status' | 'startedAt'>,
	now: number
): string | null {
	if (status !== DeploymentStatus.Running || !startedAt) return null;
	const minutes = Math.floor(
		(now - new Date(startedAt).getTime()) / MILLISECONDS_PER_MINUTE
	);
	return minutes >= LONG_DEPLOYMENT_MINUTES
		? formatDuration(minutes * SECONDS_PER_MINUTE, DurationStyle.Long)
		: null;
}
