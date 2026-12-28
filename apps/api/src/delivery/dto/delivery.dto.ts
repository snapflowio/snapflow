/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import { nullableInteger } from '../../common/dto/fields/number.field';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type { Delivery } from '../entities/delivery.entity';
import type { DeliveryAttempt } from '../entities/delivery-attempt.entity';

export const deliveryProgressShape = {
	attempts: z.int(),
	nextAttemptAt: nullableTimestamp,
	lastAttemptAt: nullableTimestamp,
	lastResponseStatus: nullableInteger,
	createdAt: z.iso.datetime(),
} as const;

export function deliveryProgress(delivery: Delivery) {
	return {
		attempts: delivery.attempts,
		nextAttemptAt: toIsoStringOrNull(delivery.nextAttemptAt),
		lastAttemptAt: toIsoStringOrNull(delivery.lastAttemptAt),
		lastResponseStatus: delivery.lastResponseStatus,
		createdAt: delivery.createdAt.toISOString(),
	};
}

export const deliveryAttemptShape = {
	id: z.string(),
	succeeded: z.boolean(),
	responseStatus: nullableInteger,
	responseBody: z.string().nullable().meta({
		description: 'Response body truncated to the first 4 KiB',
	}),
	error: z.string().nullable(),
	durationMilliseconds: z.int(),
	createdAt: z.iso.datetime(),
} as const;

export function toDeliveryAttemptDto(attempt: DeliveryAttempt) {
	return {
		id: attempt.id,
		trigger: attempt.trigger,
		succeeded: attempt.succeeded,
		responseStatus: attempt.responseStatus,
		responseBody: attempt.responseBody,
		error: attempt.error,
		durationMilliseconds: attempt.durationMilliseconds,
		createdAt: attempt.createdAt.toISOString(),
	};
}
