/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { ServiceRuntimeState } from '@snapflow/schemas/service/enums/service-runtime-state.enum';
import { FundingNoticeKind } from '../../billing/constants/funding.constants';
import { SnapshotState } from '../../snapshot/enums/snapshot-state.enum';
import { VolumeState } from '../../volume/enums/volume-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { WebhookEventType } from '../enums/webhook-event-type.enum';

export const SANDBOX_STATE_WEBHOOK_EVENT: Partial<
	Record<WorkloadState, WebhookEventType>
> = {
	[WorkloadState.STARTED]: WebhookEventType.SANDBOX_STARTED,
	[WorkloadState.STOPPED]: WebhookEventType.SANDBOX_STOPPED,
	[WorkloadState.PAUSED]: WebhookEventType.SANDBOX_PAUSED,
	[WorkloadState.ARCHIVED]: WebhookEventType.SANDBOX_ARCHIVED,
	[WorkloadState.DESTROYED]: WebhookEventType.SANDBOX_DELETED,
	[WorkloadState.ERROR]: WebhookEventType.SANDBOX_ERROR,
	[WorkloadState.BUILD_FAILED]: WebhookEventType.SANDBOX_ERROR,
	[WorkloadState.MACHINE_UNAVAILABLE]:
		WebhookEventType.SANDBOX_MACHINE_UNAVAILABLE,
};

export const SERVICE_RUNTIME_STATE_WEBHOOK_EVENT: Partial<
	Record<ServiceRuntimeState, WebhookEventType>
> = {
	[ServiceRuntimeState.RUNNING]: WebhookEventType.SERVICE_STARTED,
	[ServiceRuntimeState.STOPPED]: WebhookEventType.SERVICE_STOPPED,
	[ServiceRuntimeState.CRASHED]: WebhookEventType.SERVICE_CRASHED,
	[ServiceRuntimeState.DEGRADED]: WebhookEventType.SERVICE_UNHEALTHY,
	[ServiceRuntimeState.UNHEALTHY]: WebhookEventType.SERVICE_UNHEALTHY,
	[ServiceRuntimeState.UNREACHABLE]: WebhookEventType.SERVICE_UNHEALTHY,
	[ServiceRuntimeState.MACHINE_UNAVAILABLE]:
		WebhookEventType.SERVICE_MACHINE_UNAVAILABLE,
};

export const SNAPSHOT_STATE_WEBHOOK_EVENT: Partial<
	Record<SnapshotState, WebhookEventType>
> = {
	[SnapshotState.ACTIVE]: WebhookEventType.SNAPSHOT_READY,
	[SnapshotState.ERROR]: WebhookEventType.SNAPSHOT_FAILED,
	[SnapshotState.BUILD_FAILED]: WebhookEventType.SNAPSHOT_FAILED,
};

export const VOLUME_STATE_WEBHOOK_EVENT: Partial<
	Record<VolumeState, WebhookEventType>
> = {
	[VolumeState.READY]: WebhookEventType.VOLUME_READY,
	[VolumeState.DELETED]: WebhookEventType.VOLUME_DELETED,
	[VolumeState.RELEASED]: WebhookEventType.VOLUME_ERROR,
	[VolumeState.RESTORE_FAILED]: WebhookEventType.VOLUME_ERROR,
};

export const DEPLOYMENT_STATUS_WEBHOOK_EVENT: Record<
	DeploymentStatus,
	WebhookEventType
> = {
	[DeploymentStatus.QUEUED]: WebhookEventType.DEPLOYMENT_QUEUED,
	[DeploymentStatus.RUNNING]: WebhookEventType.DEPLOYMENT_STARTED,
	[DeploymentStatus.DONE]: WebhookEventType.DEPLOYMENT_SUCCEEDED,
	[DeploymentStatus.ERROR]: WebhookEventType.DEPLOYMENT_FAILED,
	[DeploymentStatus.CANCELLED]: WebhookEventType.DEPLOYMENT_CANCELLED,
};

export const FUNDING_NOTICE_WEBHOOK_EVENT: Record<
	FundingNoticeKind,
	WebhookEventType
> = {
	[FundingNoticeKind.RUNWAY_WARNING]: WebhookEventType.BILLING_LOW_BALANCE,
	[FundingNoticeKind.COMPUTE_STOPPED]:
		WebhookEventType.BILLING_WORKLOADS_STOPPED_FOR_FUNDS,
	[FundingNoticeKind.DISK_RELEASE_SCHEDULED]:
		WebhookEventType.BILLING_DISK_RELEASE_SCHEDULED,
	[FundingNoticeKind.STORED_DATA_DELETION_SCHEDULED]:
		WebhookEventType.BILLING_STORED_DATA_DELETION_SCHEDULED,
	[FundingNoticeKind.AUTO_TOP_UP_FAILED]:
		WebhookEventType.BILLING_AUTO_TOP_UP_FAILED,
	[FundingNoticeKind.SIGNER_EXPIRING]: WebhookEventType.BILLING_SIGNER_EXPIRING,
	[FundingNoticeKind.SIGNER_EXPIRED]: WebhookEventType.BILLING_SIGNER_EXPIRED,
	[FundingNoticeKind.SIGNER_REVOKED]: WebhookEventType.BILLING_SIGNER_REVOKED,
	[FundingNoticeKind.SPEND_LIMIT_WARNING]:
		WebhookEventType.BILLING_SPEND_LIMIT_WARNING,
	[FundingNoticeKind.SPEND_LIMIT_REACHED]:
		WebhookEventType.BILLING_SPEND_LIMIT_REACHED,
	[FundingNoticeKind.SANDBOX_PAUSED_FOR_PAYMENT]:
		WebhookEventType.SANDBOX_PAUSED_FOR_PAYMENT,
	[FundingNoticeKind.ACCOUNT_SUSPENDED]:
		WebhookEventType.BILLING_ACCOUNT_SUSPENDED,
	[FundingNoticeKind.SERVICE_REFUSED]: WebhookEventType.BILLING_SERVICE_REFUSED,
	[FundingNoticeKind.REFUND_PAID]: WebhookEventType.BILLING_REFUND_PAID,
	[FundingNoticeKind.SANCTIONS_REVIEW_PENDING]:
		WebhookEventType.BILLING_SANCTIONS_REVIEW_PENDING,
	[FundingNoticeKind.SANCTIONS_CASE_CLEARED]:
		WebhookEventType.BILLING_SANCTIONS_CASE_CLEARED,
	[FundingNoticeKind.VAT_NUMBER_REJECTED]:
		WebhookEventType.BILLING_VAT_NUMBER_REJECTED,
};

export const WEBHOOK_DEDUPLICATION_SEPARATOR = ':';
