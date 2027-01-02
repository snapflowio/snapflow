/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	WebhookDeliveryStatus,
	type WebhookEndpoint,
} from '@snapflow/api-client';
import { WEBHOOK_RESPONSE_CLASSES } from '@snapflow/schemas/webhook/constants/webhook.constants';
import * as z from 'zod';
import type { WebhookDeliveryFilters } from '#lib/api/webhooks.ts';

import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';
import { DELIVERY_STATUS_LABEL } from '#lib/features/deliveries/lib/delivery-display.ts';
import { matchesSearch, pluralize } from '#lib/utils/text.ts';
import { WEBHOOK_EVENT_TYPES, webhookEventLabel } from './webhook-events.ts';

const ALL = 'all';
const ROOT_PATH = '/';

export type HttpClass = (typeof WEBHOOK_RESPONSE_CLASSES)[number];

export type DeliveryStatusFilter = WebhookDeliveryStatus | typeof ALL;
export type HttpClassFilter = HttpClass | typeof ALL;
export type EventFilter = string;

export const webhookEndpointsSearchSchema = z.object({
	search: z.string().catch(''),
	create: z.stringbool().optional().catch(undefined),
});

export const webhookDeliveriesSearchSchema = z.object({
	status: z.enum([ALL, ...Object.values(WebhookDeliveryStatus)]).catch(ALL),
	http: z.enum([ALL, ...WEBHOOK_RESPONSE_CLASSES]).catch(ALL),
	event: z.enum([ALL, ...WEBHOOK_EVENT_TYPES]).catch(ALL),
});

const HTTP_CLASS_LABEL: Record<HttpClass, string> = {
	'2xx': '2xx',
	'3xx': '3xx',
	'4xx': '4xx',
	'5xx': '5xx',
	none: 'No response',
};

export const DELIVERY_STATUS_FILTER_OPTIONS: readonly ChipOption<DeliveryStatusFilter>[] =
	[
		{ value: ALL, label: 'All statuses' },
		...Object.values(WebhookDeliveryStatus).map((status) => ({
			value: status,
			label: DELIVERY_STATUS_LABEL[status],
		})),
	];

export const HTTP_CLASS_FILTER_OPTIONS: readonly ChipOption<HttpClassFilter>[] =
	[
		{ value: ALL, label: 'All responses' },
		...WEBHOOK_RESPONSE_CLASSES.map((httpClass) => ({
			value: httpClass,
			label: HTTP_CLASS_LABEL[httpClass],
		})),
	];

export function eventFilterOptions(
	eventTypes: readonly string[]
): ChipOption<EventFilter>[] {
	return [
		{ value: ALL, label: 'All events' },
		...eventTypes.map((type) => ({
			value: type,
			label: webhookEventLabel(type),
		})),
	];
}

export type DeliveryFilters = z.output<typeof webhookDeliveriesSearchSchema>;

export function deliveryFilterQuery({
	status,
	http,
	event,
}: DeliveryFilters): WebhookDeliveryFilters {
	return {
		status: status === ALL ? undefined : status,
		responseClass: http === ALL ? undefined : http,
		eventType: event === ALL ? undefined : event,
	};
}

export function deliveriesFiltered(
	status: DeliveryStatusFilter,
	http: HttpClassFilter,
	event: EventFilter
): boolean {
	return status !== ALL || http !== ALL || event !== ALL;
}

export const CLEARED_DELIVERY_FILTERS = {
	status: ALL,
	http: ALL,
	event: ALL,
} as const;

export interface EndpointAddress {
	host: string;
	path: string;
}

export function endpointAddress(endpoint: WebhookEndpoint): EndpointAddress {
	try {
		const url = new URL(endpoint.url);
		const path = `${url.pathname === ROOT_PATH ? '' : url.pathname}${url.search}`;
		return { host: url.host, path };
	} catch {
		return { host: endpoint.url, path: '' };
	}
}

export function endpointEvents({ eventTypes }: WebhookEndpoint): string {
	const [first, ...others] = eventTypes;
	return first && others.length === 0
		? webhookEventLabel(first)
		: pluralize(eventTypes.length, 'event');
}

export function matchesEndpoint(
	endpoint: WebhookEndpoint,
	search: string
): boolean {
	return matchesSearch(search, [endpoint.url, endpoint.description]);
}

export function deleteEndpointCopy(endpoint: WebhookEndpoint): ConfirmCopy {
	return {
		title: 'Delete webhook endpoint',
		text: [
			'Deliveries to ',
			{ text: endpoint.url, bold: true },
			' stop and its delivery log is removed. ',
			{ text: "This can't be undone.", error: true },
		],
		confirmLabel: 'Delete webhook endpoint',
	};
}
