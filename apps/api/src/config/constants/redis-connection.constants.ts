/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FullJitterBackoff } from '../../common/utils/concurrency/full-jitter-backoff.util';

export const REDIS_MAXIMUM_RETRIES_PER_REQUEST = 1;

export const REDIS_STALL_WINDOWS_PER_COMMAND =
	REDIS_MAXIMUM_RETRIES_PER_REQUEST + 1;

export const REDIS_TCP_KEEPALIVE_INITIAL_DELAY_MILLISECONDS = 10_000;

export const REDIS_RECONNECT_BACKOFF: FullJitterBackoff = {
	baseMilliseconds: 50,
	capMilliseconds: 5_000,
};
