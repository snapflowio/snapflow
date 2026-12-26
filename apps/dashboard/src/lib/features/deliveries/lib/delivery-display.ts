/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import {
	type NotificationDeliveryAttempt,
	WebhookAttemptTrigger,
	type WebhookDelivery,
	type WebhookDeliveryAttempt,
	WebhookDeliveryStatus,
	type WebhookEndpoint,
	WebhookEndpointDisabledReason,
} from '@snapflow/api-client';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { formatRelativeTime } from '#lib/components/resource/table/time-cell.ts';
import type {
	StatusRingShape,
	StatusRingTone,
} from '#lib/components/ui/status/status-ring.svelte';

const META_SEPARATOR = ' · ';
const NO_RESPONSE_LABEL = 'None';
const NO_DELIVERIES_LABEL = 'No deliveries yet';
const MANUAL_ATTEMPT_LABEL = 'sent by hand';
const SECONDS_FRACTION_DIGITS = 1;

export const DELIVERY_PARAM = 'delivery';

export type DeliveryRecord = Pick<
	WebhookDelivery,
	| 'id'
	| 'status'
	| 'attempts'
	| 'lastResponseStatus'
	| 'nextAttemptAt'
	| 'createdAt'
>;

export type DeliveryAttempt =
	| WebhookDeliveryAttempt
	| NotificationDeliveryAttempt;

export type DeliveryTarget = Pick<
	WebhookEndpoint,
	'enabled' | 'disabledReason' | 'failingSince' | 'lastSucceededAt'
>;

export interface StatusDisplay {
	label: string;
	shape: StatusRingShape;
	tone: StatusRingTone;
	live?: boolean;
}

export const DELIVERY_STATUS_LABEL: Readonly<
	Record<WebhookDeliveryStatus, string>
> = {
	[WebhookDeliveryStatus.Pending]: 'Retrying',
	[WebhookDeliveryStatus.Succeeded]: 'Delivered',
	[WebhookDeliveryStatus.Failed]: 'Failed',
};

export function deliveryStatusDisplay({
	status,
	attempts,
}: DeliveryRecord): StatusDisplay {
	switch (status) {
		case WebhookDeliveryStatus.Succeeded:
			return {
				label: DELIVERY_STATUS_LABEL.succeeded,
				shape: 'check',
				tone: 'success',
			};
		case WebhookDeliveryStatus.Failed:
			return {
				label: DELIVERY_STATUS_LABEL.failed,
				shape: 'cross',
				tone: 'error',
			};
		case WebhookDeliveryStatus.Pending:
			return attempts === 0
				? { label: 'Queued', shape: 'dashed', tone: 'neutral', live: true }
				: {
						label: DELIVERY_STATUS_LABEL.pending,
						shape: 'half',
						tone: 'warning',
						live: true,
					};
	}
}

export function responseCodeLabel(status: number | null): string {
	return status === null ? NO_RESPONSE_LABEL : String(status);
}

export function attemptSummary(attempt: DeliveryAttempt): string {
	const seconds = (
		attempt.durationMilliseconds / MILLISECONDS_PER_SECOND
	).toFixed(SECONDS_FRACTION_DIGITS);
	return [
		responseCodeLabel(attempt.responseStatus),
		`${seconds}s`,
		...(attempt.trigger === WebhookAttemptTrigger.Manual
			? [MANUAL_ATTEMPT_LABEL]
			: []),
	].join(META_SEPARATOR);
}

export function targetStoppedForFailures({
	enabled,
	disabledReason,
}: DeliveryTarget): boolean {
	return !enabled && disabledReason === WebhookEndpointDisabledReason.Failing;
}

export function targetStatusDisplay(target: DeliveryTarget): StatusDisplay {
	if (target.enabled) {
		return target.failingSince
			? { label: 'Failing', shape: 'alert', tone: 'warning' }
			: { label: 'Enabled', shape: 'check', tone: 'success' };
	}
	return targetStoppedForFailures(target)
		? { label: 'Stopped', shape: 'cross', tone: 'error' }
		: { label: 'Disabled', shape: 'paused', tone: 'neutral' };
}

export function targetHealth({
	failingSince,
	lastSucceededAt,
}: DeliveryTarget): string {
	if (failingSince) return `Failing since ${formatRelativeTime(failingSince)}`;
	return lastSucceededAt
		? `Last delivery ${formatRelativeTime(lastSucceededAt)}`
		: NO_DELIVERIES_LABEL;
}
