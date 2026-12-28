/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BadRequestException,
	ConflictException,
	NotFoundException,
} from '@nestjs/common';
import { NOTIFICATION_CHANNEL_LIMITS } from '@snapflow/schemas/notification-channel/constants/notification-channel.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { NotificationChannelErrorCode } from '../enums/notification-channel-error-code.enum';

export const NOTIFICATION_CHANNEL_ERRORS = {
	notFound: () =>
		new NotFoundException(
			apiError(
				NotificationChannelErrorCode.NOT_FOUND,
				'Notification channel not found. Check the ID and try again.'
			)
		),
	limitReached: () =>
		new ConflictException(
			apiError(
				NotificationChannelErrorCode.LIMIT_REACHED,
				`An organization can have at most ${NOTIFICATION_CHANNEL_LIMITS.MAXIMUM_PER_ORGANIZATION} notification channels. Delete a channel you no longer use, then try again.`
			)
		),
	typeImmutable: () =>
		new BadRequestException(
			apiError(
				NotificationChannelErrorCode.TYPE_IMMUTABLE,
				'The channel type cannot change. Create a new channel of the other type instead.'
			)
		),
	destinationRejected: (reason: string) =>
		new BadRequestException(
			apiError(
				NotificationChannelErrorCode.DESTINATION_REJECTED,
				`${reason}. Use a public address the channel can reach.`
			)
		),
	recipientNotVerified: (emails: readonly string[]) =>
		new BadRequestException(
			apiError(
				NotificationChannelErrorCode.RECIPIENT_NOT_VERIFIED,
				`${emails.join(', ')} ${emails.length === 1 ? 'is not a verified email' : 'are not verified emails'} of a member of this organization. Invite them or ask them to verify their email first.`
			)
		),
	deliveryNotFound: () =>
		new NotFoundException(
			apiError(
				NotificationChannelErrorCode.DELIVERY_NOT_FOUND,
				'Notification delivery not found. Check the ID and try again.'
			)
		),
	deliveryInFlight: () =>
		new ConflictException(
			apiError(
				NotificationChannelErrorCode.DELIVERY_IN_FLIGHT,
				'This notification is being sent right now. Wait for the attempt to finish, then try again.'
			)
		),
	testFailed: (reason: string) =>
		new BadRequestException(
			apiError(
				NotificationChannelErrorCode.TEST_FAILED,
				`Error testing the notification: ${reason}. Check the channel settings and try again.`
			)
		),
} as const;
