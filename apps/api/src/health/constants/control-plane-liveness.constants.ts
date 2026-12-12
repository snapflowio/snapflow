/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_HOUR,
	MILLISECONDS_PER_SECOND,
} from '@snapflow/schemas/common/constants/time.constants';

const BEAT_INTERVAL_MILLISECONDS = 10 * MILLISECONDS_PER_SECOND;
const MISSED_BEATS_TOLERATED = 3;
const RETENTION_HOURS = 24;

export const CONTROL_PLANE_LIVENESS = {
	beatIntervalMilliseconds: BEAT_INTERVAL_MILLISECONDS,
	toleranceMilliseconds: BEAT_INTERVAL_MILLISECONDS * MISSED_BEATS_TOLERATED,
	retentionMilliseconds: RETENTION_HOURS * MILLISECONDS_PER_HOUR,
} as const;
