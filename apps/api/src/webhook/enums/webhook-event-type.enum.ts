/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export enum WebhookEventType {
	PROJECT_CREATED = 'project.created',
	PROJECT_DELETED = 'project.deleted',
	ENVIRONMENT_CREATED = 'environment.created',
	ENVIRONMENT_DELETED = 'environment.deleted',
	SERVICE_CREATED = 'service.created',
	SERVICE_UPDATED = 'service.updated',
	SERVICE_DELETED = 'service.deleted',
	SERVICE_STARTED = 'service.started',
	SERVICE_STOPPED = 'service.stopped',
	SERVICE_CRASHED = 'service.crashed',
	SERVICE_UNHEALTHY = 'service.unhealthy',
	SERVICE_MACHINE_UNAVAILABLE = 'service.machine_unavailable',
	DEPLOYMENT_QUEUED = 'deployment.queued',
	DEPLOYMENT_STARTED = 'deployment.started',
	DEPLOYMENT_SUCCEEDED = 'deployment.succeeded',
	DEPLOYMENT_FAILED = 'deployment.failed',
	DEPLOYMENT_CANCELLED = 'deployment.cancelled',
	DEPLOYMENT_ROLLED_BACK = 'deployment.rolled_back',
	BACKUP_SUCCEEDED = 'backup.succeeded',
	BACKUP_FAILED = 'backup.failed',
	VOLUME_ARCHIVE_SUCCEEDED = 'volume_archive.succeeded',
	VOLUME_ARCHIVE_FAILED = 'volume_archive.failed',
	SCHEDULE_SUCCEEDED = 'schedule.succeeded',
	SCHEDULE_FAILED = 'schedule.failed',
	SCHEDULE_DISABLED = 'schedule.disabled',
	PREVIEW_DEPLOYMENT_CREATED = 'preview_deployment.created',
	PREVIEW_DEPLOYMENT_DELETED = 'preview_deployment.deleted',
	DOMAIN_VERIFIED = 'domain.verified',
	DOMAIN_FAILED = 'domain.failed',
	SANDBOX_CREATED = 'sandbox.created',
	SANDBOX_STARTED = 'sandbox.started',
	SANDBOX_STOPPED = 'sandbox.stopped',
	SANDBOX_ARCHIVED = 'sandbox.archived',
	SANDBOX_DELETED = 'sandbox.deleted',
	SANDBOX_ERROR = 'sandbox.error',
	SANDBOX_MACHINE_UNAVAILABLE = 'sandbox.machine_unavailable',
	SANDBOX_PAUSED = 'sandbox.paused',
	SANDBOX_PAUSED_FOR_PAYMENT = 'sandbox.paused_for_payment',
	SANDBOX_PREEMPTED = 'sandbox.preempted',
	SANDBOX_STATE_UPDATED = 'sandbox.state_updated',
	SNAPSHOT_READY = 'snapshot.ready',
	SNAPSHOT_FAILED = 'snapshot.failed',
	SNAPSHOT_DELETED = 'snapshot.deleted',
	VOLUME_CREATED = 'volume.created',
	VOLUME_READY = 'volume.ready',
	VOLUME_DELETED = 'volume.deleted',
	VOLUME_ERROR = 'volume.error',
	BILLING_LOW_BALANCE = 'billing.low_balance',
	BILLING_WORKLOADS_STOPPED_FOR_FUNDS = 'billing.workloads_stopped_for_funds',
	BILLING_AUTO_TOP_UP_FAILED = 'billing.auto_top_up_failed',
	BILLING_DISK_RELEASE_SCHEDULED = 'billing.disk_release_scheduled',
	BILLING_STORED_DATA_DELETION_SCHEDULED = 'billing.stored_data_deletion_scheduled',
	BILLING_SIGNER_EXPIRING = 'billing.signer_expiring',
	BILLING_SIGNER_EXPIRED = 'billing.signer_expired',
	BILLING_SIGNER_REVOKED = 'billing.signer_revoked',
	BILLING_SPEND_LIMIT_WARNING = 'billing.spend_limit_warning',
	BILLING_SPEND_LIMIT_REACHED = 'billing.spend_limit_reached',
	BILLING_ACCOUNT_SUSPENDED = 'billing.account_suspended',
	BILLING_SERVICE_REFUSED = 'billing.service_refused',
	BILLING_REFUND_PAID = 'billing.refund_paid',
	BILLING_SANCTIONS_REVIEW_PENDING = 'billing.sanctions_review_pending',
	BILLING_SANCTIONS_CASE_CLEARED = 'billing.sanctions_case_cleared',
	BILLING_VAT_NUMBER_REJECTED = 'billing.vat_number_rejected',
	USAGE_API_KEY_BUDGET_EXHAUSTED = 'usage.api_key_budget_exhausted',
	WEBHOOK_TEST = 'webhook.test',
}

export type SubscribableWebhookEventType = Exclude<
	WebhookEventType,
	WebhookEventType.WEBHOOK_TEST
>;

export const SUBSCRIBABLE_WEBHOOK_EVENT_TYPES: readonly SubscribableWebhookEventType[] =
	Object.values(WebhookEventType).filter(
		(type): type is SubscribableWebhookEventType =>
			type !== WebhookEventType.WEBHOOK_TEST
	);

export const webhookEventTypeSchema = contract(
	'WebhookEventType',
	z.enum(WebhookEventType)
);

export const webhookSubscribableEventTypeSchema = contract(
	'WebhookSubscribableEventType',
	z.enum(SUBSCRIBABLE_WEBHOOK_EVENT_TYPES)
);
