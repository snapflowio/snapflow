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
	type CreateNotificationChannel,
	createNotificationChannel,
	deleteNotificationChannel,
	type ListNotificationDeliveriesData,
	listNotificationChannels,
	listNotificationDeliveries,
	listNotificationDeliveryAttempts,
	resendNotificationDelivery,
	testNotificationChannel,
	type UpdateNotificationChannel,
	updateNotificationChannel,
} from '@snapflow/api-client';
import {
	type ApiContext,
	ApiResource,
	type ListQueryOf,
	type RequestOptions,
} from '../core/api-resource';
import { ResourceHandle } from '../core/scope';

export class NotificationChannels extends ApiResource {
	list(options?: RequestOptions) {
		return this.request(listNotificationChannels, {}, options);
	}

	create(body: CreateNotificationChannel, options?: RequestOptions) {
		return this.request(createNotificationChannel, { body }, options);
	}
}

export class NotificationDeliveries extends ResourceHandle {
	list(
		query: ListQueryOf<ListNotificationDeliveriesData> = {},
		options?: RequestOptions
	) {
		return this.paginate((cursor) =>
			this.request(
				listNotificationDeliveries,
				{ path: { channelId: this.id }, query: { ...query, cursor } },
				options
			)
		);
	}
}

export class NotificationDelivery extends ApiResource {
	constructor(
		context: ApiContext,
		readonly channelId: string,
		readonly id: string
	) {
		super(context);
	}

	attempts(options?: RequestOptions) {
		return this.request(
			listNotificationDeliveryAttempts,
			{ path: { channelId: this.channelId, deliveryId: this.id } },
			options
		);
	}

	resend(options?: RequestOptions) {
		return this.request(
			resendNotificationDelivery,
			{ path: { channelId: this.channelId, deliveryId: this.id } },
			options
		);
	}
}

export class NotificationChannel extends ResourceHandle {
	readonly deliveries: NotificationDeliveries;

	constructor(context: ApiContext, id: string) {
		super(context, id);
		this.deliveries = new NotificationDeliveries(context, id);
	}

	delivery(deliveryId: string): NotificationDelivery {
		return new NotificationDelivery(this.context, this.id, deliveryId);
	}

	update(body: UpdateNotificationChannel, options?: RequestOptions) {
		return this.request(
			updateNotificationChannel,
			{ path: { channelId: this.id }, body },
			options
		);
	}

	delete(options?: RequestOptions) {
		return this.request(
			deleteNotificationChannel,
			{ path: { channelId: this.id } },
			options
		);
	}

	test(options?: RequestOptions) {
		return this.request(
			testNotificationChannel,
			{ path: { channelId: this.id } },
			options
		);
	}
}
