/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_DAY,
	MILLISECONDS_PER_MINUTE,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';

export const MACHINE_ALTERNATIVE_LIMIT = 5;

export const WORKLOAD_PRICE_JOB = {
	PRICE_CHANGE: 'apply-sandbox-price-changes',
	LOCK_TTL_SECONDS: 5 * SECONDS_PER_MINUTE,
} as const;

export const WORKLOAD_PRICE_BATCH_SIZE = 100;

export const WORKLOAD_REPRICE_BACKOFF = {
	baseMilliseconds: MILLISECONDS_PER_MINUTE,
	capMilliseconds: MILLISECONDS_PER_DAY,
} as const;
