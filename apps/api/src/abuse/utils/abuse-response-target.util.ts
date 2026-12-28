/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { UTC_TIME_ZONE } from '../../common/constants/business-day.constants';
import { endOfBusinessDaysAfter } from '../../common/utils/business-day.util';
import { addSeconds } from '../../common/utils/time.util';
import type { AbuseResponseTarget } from '../types/abuse-response-target.types';

export function abuseResponseDueAt(
	target: AbuseResponseTarget,
	receivedAt: Date
): Date {
	return 'hours' in target
		? addSeconds(receivedAt, target.hours * SECONDS_PER_HOUR)
		: endOfBusinessDaysAfter(receivedAt, target.businessDays, UTC_TIME_ZONE);
}
