/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';
import {
	SECONDS_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { DeliveryKind } from '../enums/delivery-kind.enum';

export const DELIVERY_DISPATCH = {
	pollExpression: CronExpression.EVERY_SECOND,
	jobName: 'dispatch-deliveries',
	concurrency: {
		[DeliveryKind.WEBHOOK]: 50,
		[DeliveryKind.CHANNEL]: 50,
		[DeliveryKind.EMAIL]: 5,
	},
	perTargetLimit: 5,
	perOrganizationLimit: 20,
	leaseMarginSeconds: 30,
	failureBackoffSeconds: 60,
} as const;

export const DELIVERY_RETRY_DELAYS_SECONDS: readonly number[] = [
	5,
	5 * SECONDS_PER_MINUTE,
	30 * SECONDS_PER_MINUTE,
	2 * SECONDS_PER_HOUR,
	5 * SECONDS_PER_HOUR,
	10 * SECONDS_PER_HOUR,
	10 * SECONDS_PER_HOUR,
];

export const DELIVERY_RETRY_JITTER_RATIO = 0.1;

export const DELIVERY_MAXIMUM_ATTEMPTS =
	DELIVERY_RETRY_DELAYS_SECONDS.length + 1;

export const DELIVERY_EMAIL_MAXIMUM_ATTEMPTS = DELIVERY_MAXIMUM_ATTEMPTS - 1;

export const DELIVERY_ERROR_MAX_LENGTH = 2_000;

export const DELIVERY_RESPONSE_EXCERPT_LENGTH = 300;

export const DELIVERY_TARGET_COLUMN = {
	[DeliveryKind.WEBHOOK]: 'endpointId',
	[DeliveryKind.CHANNEL]: 'channelId',
	[DeliveryKind.EMAIL]: 'userId',
} as const satisfies Record<DeliveryKind, string>;
