/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HOURS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { BUSINESS_DAY_TIME_ZONE } from '../../../common/constants/business-day.constants';
import { addBusinessHours as addCalendarBusinessHours } from '../../../common/utils/business-day.util';

export function addBusinessHours(start: Date, hours: number): Date {
	return addCalendarBusinessHours(start, hours, BUSINESS_DAY_TIME_ZONE);
}

export function addBusinessDays(start: Date, days: number): Date {
	return addBusinessHours(start, days * HOURS_PER_DAY);
}
