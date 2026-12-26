/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum NotificationChannelErrorCode {
	NOT_FOUND = 'notification_channel_not_found',
	LIMIT_REACHED = 'notification_channel_limit_reached',
	TYPE_IMMUTABLE = 'notification_channel_type_immutable',
	DESTINATION_REJECTED = 'notification_channel_destination_rejected',
	RECIPIENT_NOT_VERIFIED = 'notification_channel_recipient_not_verified',
	DELIVERY_NOT_FOUND = 'notification_delivery_not_found',
	DELIVERY_IN_FLIGHT = 'notification_delivery_in_flight',
	TEST_FAILED = 'notification_channel_test_failed',
}
