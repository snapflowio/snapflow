/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	WebhookSubscribableEventType,
	type WebhookSubscribableEventType as WebhookSubscribableEventTypeValue,
} from '@snapflow/api-client';

export const WEBHOOK_EVENT_LABEL: Record<
	WebhookSubscribableEventTypeValue,
	string
> = {
	[WebhookSubscribableEventType.ProjectCreated]: 'Project created',
	[WebhookSubscribableEventType.ProjectDeleted]: 'Project deleted',
	[WebhookSubscribableEventType.EnvironmentCreated]: 'Environment created',
	[WebhookSubscribableEventType.EnvironmentDeleted]: 'Environment deleted',
	[WebhookSubscribableEventType.ServiceCreated]: 'Service created',
	[WebhookSubscribableEventType.ServiceUpdated]: 'Service updated',
	[WebhookSubscribableEventType.ServiceStarted]: 'Service started',
	[WebhookSubscribableEventType.ServiceStopped]: 'Service stopped',
	[WebhookSubscribableEventType.ServiceCrashed]: 'Service crashed',
	[WebhookSubscribableEventType.ServiceUnhealthy]: 'Service unhealthy',
	[WebhookSubscribableEventType.ServiceMachineUnavailable]:
		'Service machine unavailable',
	[WebhookSubscribableEventType.ServiceDeleted]: 'Service deleted',
	[WebhookSubscribableEventType.DeploymentQueued]: 'Deployment queued',
	[WebhookSubscribableEventType.DeploymentStarted]: 'Deployment started',
	[WebhookSubscribableEventType.DeploymentSucceeded]: 'Deployment succeeded',
	[WebhookSubscribableEventType.DeploymentFailed]: 'Deployment failed',
	[WebhookSubscribableEventType.DeploymentCancelled]: 'Deployment cancelled',
	[WebhookSubscribableEventType.DeploymentRolledBack]: 'Deployment rolled back',
	[WebhookSubscribableEventType.PreviewDeploymentCreated]: 'Preview created',
	[WebhookSubscribableEventType.PreviewDeploymentDeleted]: 'Preview deleted',
	[WebhookSubscribableEventType.DomainVerified]: 'Domain verified',
	[WebhookSubscribableEventType.DomainFailed]: 'Domain verification failed',
	[WebhookSubscribableEventType.BackupSucceeded]: 'Database backup succeeded',
	[WebhookSubscribableEventType.BackupFailed]: 'Database backup failed',
	[WebhookSubscribableEventType.VolumeArchiveSucceeded]:
		'Volume backup succeeded',
	[WebhookSubscribableEventType.VolumeArchiveFailed]: 'Volume backup failed',
	[WebhookSubscribableEventType.ScheduleSucceeded]: 'Schedule succeeded',
	[WebhookSubscribableEventType.ScheduleFailed]: 'Schedule failed',
	[WebhookSubscribableEventType.ScheduleDisabled]: 'Schedule turned off',
	[WebhookSubscribableEventType.SandboxCreated]: 'Sandbox created',
	[WebhookSubscribableEventType.SandboxStarted]: 'Sandbox started',
	[WebhookSubscribableEventType.SandboxStopped]: 'Sandbox stopped',
	[WebhookSubscribableEventType.SandboxArchived]: 'Sandbox archived',
	[WebhookSubscribableEventType.SandboxDeleted]: 'Sandbox deleted',
	[WebhookSubscribableEventType.SandboxError]: 'Sandbox error',
	[WebhookSubscribableEventType.SandboxMachineUnavailable]:
		'Sandbox machine unavailable',
	[WebhookSubscribableEventType.SandboxPaused]: 'Sandbox paused',
	[WebhookSubscribableEventType.SandboxPausedForPayment]:
		'Sandbox paused for payment',
	[WebhookSubscribableEventType.SandboxPreempted]: 'Sandbox preempted',
	[WebhookSubscribableEventType.SandboxStateUpdated]: 'Sandbox state changed',
	[WebhookSubscribableEventType.SnapshotReady]: 'Snapshot ready',
	[WebhookSubscribableEventType.SnapshotFailed]: 'Snapshot failed',
	[WebhookSubscribableEventType.SnapshotDeleted]: 'Snapshot deleted',
	[WebhookSubscribableEventType.VolumeCreated]: 'Volume created',
	[WebhookSubscribableEventType.VolumeReady]: 'Volume ready',
	[WebhookSubscribableEventType.VolumeDeleted]: 'Volume deleted',
	[WebhookSubscribableEventType.VolumeError]: 'Volume error',
	[WebhookSubscribableEventType.BillingLowBalance]: 'Low balance',
	[WebhookSubscribableEventType.BillingWorkloadsStoppedForFunds]:
		'Workloads stopped for funds',
	[WebhookSubscribableEventType.BillingAutoTopUpFailed]: 'Auto top-up failed',
	[WebhookSubscribableEventType.BillingDiskReleaseScheduled]:
		'Disk release scheduled',
	[WebhookSubscribableEventType.BillingStoredDataDeletionScheduled]:
		'Stored data deletion scheduled',
	[WebhookSubscribableEventType.BillingSignerExpiring]:
		'Spending signer expiring',
	[WebhookSubscribableEventType.BillingSignerExpired]:
		'Spending signer expired',
	[WebhookSubscribableEventType.BillingSignerRevoked]:
		'Spending signer revoked',
	[WebhookSubscribableEventType.BillingSpendLimitWarning]:
		'Spend limit warning',
	[WebhookSubscribableEventType.BillingSpendLimitReached]:
		'Spend limit reached',
	[WebhookSubscribableEventType.BillingAccountSuspended]: 'Payments suspended',
	[WebhookSubscribableEventType.BillingServiceRefused]: 'Service refused',
	[WebhookSubscribableEventType.BillingRefundPaid]: 'Refund paid',
	[WebhookSubscribableEventType.BillingSanctionsReviewPending]:
		'Details check pending',
	[WebhookSubscribableEventType.BillingSanctionsCaseCleared]:
		'Details check cleared',
	[WebhookSubscribableEventType.BillingVatNumberRejected]:
		'VAT number rejected',
	[WebhookSubscribableEventType.UsageApiKeyBudgetExhausted]:
		'API key budget exhausted',
};

const EVENT_GROUP_SEPARATOR = '.';

const WEBHOOK_EVENT_GROUP_LABEL: Readonly<Record<string, string>> = {
	project: 'Projects',
	environment: 'Environments',
	service: 'Services',
	deployment: 'Deployments',
	preview_deployment: 'Previews',
	domain: 'Domains',
	backup: 'Database backups',
	volume_archive: 'Volume backups',
	schedule: 'Schedules',
	sandbox: 'Sandboxes',
	snapshot: 'Snapshots',
	volume: 'Volumes',
	billing: 'Billing',
	usage: 'Usage',
};

export const WEBHOOK_EVENT_TYPES: readonly WebhookSubscribableEventTypeValue[] =
	Object.values(WebhookSubscribableEventType);

export interface WebhookEventGroup {
	label: string;
	eventTypes: readonly WebhookSubscribableEventTypeValue[];
}

export const WEBHOOK_EVENT_GROUPS: readonly WebhookEventGroup[] =
	Object.entries(WEBHOOK_EVENT_GROUP_LABEL)
		.map(([prefix, label]) => ({
			label,
			eventTypes: WEBHOOK_EVENT_TYPES.filter((type) =>
				type.startsWith(`${prefix}${EVENT_GROUP_SEPARATOR}`)
			),
		}))
		.filter((group) => group.eventTypes.length > 0);

function isSubscribableEventType(
	type: string
): type is WebhookSubscribableEventTypeValue {
	return WEBHOOK_EVENT_TYPES.some((eventType) => eventType === type);
}

export function webhookEventLabel(type: string): string {
	return isSubscribableEventType(type) ? WEBHOOK_EVENT_LABEL[type] : type;
}
