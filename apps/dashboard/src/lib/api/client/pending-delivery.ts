/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import {
	type WebhookDelivery,
	WebhookDeliveryStatus,
} from '@snapflow/api-client';

const PENDING_DELIVERY_REFRESH_MILLISECONDS = 5_000;

type DeliveryProgress = Pick<WebhookDelivery, 'status'>;

export function pendingDeliveryRefresh(
	deliveries: readonly DeliveryProgress[]
): number | false {
	return deliveries.some(
		({ status }) => status === WebhookDeliveryStatus.Pending
	)
		? PENDING_DELIVERY_REFRESH_MILLISECONDS
		: false;
}
