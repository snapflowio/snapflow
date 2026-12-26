/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';

export const CONTAINER_HEALTH_DEFAULTS = {
	intervalSeconds: 30,
	timeoutSeconds: 30,
	retries: 3,
} as const;

export const CONTAINER_HEALTH_SHELL = ['/bin/sh', '-c'] as const;

export const CRASH_LOOP_RESTART_ATTEMPTS = 8;

export const NANOSECONDS_PER_SECOND = 1_000 * 1_000 * MILLISECONDS_PER_SECOND;

export const ENDPOINT_HEALTH_CHECK = {
	path: '/',
	intervalSeconds: 10,
	timeoutSeconds: 5,
	retries: 3,
	startPeriodSeconds: 300,
	startIntervalSeconds: 2,
} as const;
