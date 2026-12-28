/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
	type CreateWebhookEndpoint,
	createWebhookEndpoint,
	deleteWebhookEndpoint,
	getWebhookEndpoint,
	type ListWebhookDeliveriesData,
	type ListWebhookEndpointsData,
	listWebhookDeliveries,
	listWebhookDeliveryAttempts,
	listWebhookEndpoints,
	resendWebhookDelivery,
	rotateWebhookEndpointSecret,
	sendWebhookTestEvent,
	type UpdateWebhookEndpoint,
	updateWebhookEndpoint,
} from '@snapflow/api-client';
import {
	type ApiContext,
	ApiResource,
	type ListQueryOf,
	type RequestOptions,
} from '../core/api-resource';
import { ResourceHandle } from '../core/scope';

export class Webhooks extends ApiResource {
	list(
		query: ListQueryOf<ListWebhookEndpointsData> = {},
		options?: RequestOptions
	) {
		return this.paginate((cursor) =>
			this.request(
				listWebhookEndpoints,
				{ query: { ...query, cursor } },
				options
			)
		);
	}

	create(body: CreateWebhookEndpoint, options?: RequestOptions) {
		return this.request(createWebhookEndpoint, { body }, options);
	}
}

export class WebhookDeliveries extends ResourceHandle {
	list(
		query: ListQueryOf<ListWebhookDeliveriesData> = {},
		options?: RequestOptions
	) {
		return this.paginate((cursor) =>
			this.request(
				listWebhookDeliveries,
				{ path: { endpointId: this.id }, query: { ...query, cursor } },
				options
			)
		);
	}
}

export class WebhookDelivery extends ApiResource {
	constructor(
		context: ApiContext,
		readonly endpointId: string,
		readonly id: string
	) {
		super(context);
	}

	attempts(options?: RequestOptions) {
		return this.request(
			listWebhookDeliveryAttempts,
			{ path: { endpointId: this.endpointId, deliveryId: this.id } },
			options
		);
	}

	resend(options?: RequestOptions) {
		return this.request(
			resendWebhookDelivery,
			{ path: { endpointId: this.endpointId, deliveryId: this.id } },
			options
		);
	}
}

export class Webhook extends ResourceHandle {
	readonly deliveries: WebhookDeliveries;

	constructor(context: ApiContext, id: string) {
		super(context, id);
		this.deliveries = new WebhookDeliveries(context, id);
	}

	delivery(deliveryId: string): WebhookDelivery {
		return new WebhookDelivery(this.context, this.id, deliveryId);
	}

	get(options?: RequestOptions) {
		return this.request(
			getWebhookEndpoint,
			{ path: { endpointId: this.id } },
			options
		);
	}

	update(body: UpdateWebhookEndpoint, options?: RequestOptions) {
		return this.request(
			updateWebhookEndpoint,
			{ path: { endpointId: this.id }, body },
			options
		);
	}

	delete(options?: RequestOptions) {
		return this.request(
			deleteWebhookEndpoint,
			{ path: { endpointId: this.id } },
			options
		);
	}

	rotateSecret(options?: RequestOptions) {
		return this.request(
			rotateWebhookEndpointSecret,
			{ path: { endpointId: this.id } },
			options
		);
	}

	sendTestEvent(options?: RequestOptions) {
		return this.request(
			sendWebhookTestEvent,
			{ path: { endpointId: this.id } },
			options
		);
	}
}
