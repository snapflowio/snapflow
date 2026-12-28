/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import {
	LOG_SINCE_ALL,
	LOG_SINCE_UNIT_MILLISECONDS,
} from '../constants/log.constants';

type SinceUnit = keyof typeof LOG_SINCE_UNIT_MILLISECONDS;

export function sinceCutoff(since: string, now: Date): Date | null {
	if (since === LOG_SINCE_ALL) return null;
	const amount = Number.parseInt(since, 10);
	const unit = since.slice(-1) as SinceUnit;
	return new Date(
		Math.max(0, now.getTime() - amount * LOG_SINCE_UNIT_MILLISECONDS[unit])
	);
}
