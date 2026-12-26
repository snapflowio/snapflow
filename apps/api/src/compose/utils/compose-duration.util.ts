/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { NANOSECONDS_PER_SECOND } from '../../service/constants/container-health.constants';

const DURATION_PART = /(\d+(?:\.\d+)?)(ns|us|µs|ms|s|m|h)/g;
const MICROSECONDS_PER_SECOND = MILLISECONDS_PER_SECOND ** 2;

const UNIT_SECONDS: Readonly<Record<string, number>> = {
	ns: 1 / NANOSECONDS_PER_SECOND,
	us: 1 / MICROSECONDS_PER_SECOND,
	µs: 1 / MICROSECONDS_PER_SECOND,
	ms: 1 / MILLISECONDS_PER_SECOND,
	s: 1,
	m: SECONDS_PER_MINUTE,
	h: SECONDS_PER_HOUR,
};

export function durationSeconds(
	duration: string | undefined
): number | undefined {
	if (duration === undefined) return undefined;
	const seconds = [...duration.matchAll(DURATION_PART)].reduce(
		(total, [, value, unit]) => total + Number(value) * UNIT_SECONDS[unit],
		0
	);
	return Math.ceil(seconds);
}
