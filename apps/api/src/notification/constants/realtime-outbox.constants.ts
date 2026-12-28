/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_MINUTE,
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_HOUR,
} from '@snapflow/schemas/common/constants/time.constants';

export const REALTIME_BROADCAST_OUTBOX_TOPIC = 'realtime.broadcast';

export const RealtimeOutboxStatus = {
	PENDING: 'pending',
	PROCESSING: 'processing',
	PUBLISHED: 'published',
	FAILED: 'failed',
} as const;

export type RealtimeOutboxStatus =
	(typeof RealtimeOutboxStatus)[keyof typeof RealtimeOutboxStatus];

export const REALTIME_OUTBOX = {
	backoff: {
		baseMilliseconds: 2 * MILLISECONDS_PER_SECOND,
		capMilliseconds: 5 * MILLISECONDS_PER_MINUTE,
	},
	maxInFlight: 10,
	claimSeconds: 30,
	retryWindowSeconds: 23 * SECONDS_PER_HOUR,
	maximumStoredErrorLength: 2_000,
	pollExpression: '*/1 * * * * *',
} as const;
