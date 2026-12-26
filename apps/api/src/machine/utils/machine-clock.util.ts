/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MACHINE_CLOCK_TOLERANCE_SECONDS } from '@snapflow/schemas/machine/constants/machine-clock.constants';
import { addSeconds } from '../../common/utils/time.util';

export function withinMachineClock(
	machineTime: Date,
	from: Date,
	to: Date
): boolean {
	return (
		machineTime >= addSeconds(from, -MACHINE_CLOCK_TOLERANCE_SECONDS) &&
		machineTime <= addSeconds(to, MACHINE_CLOCK_TOLERANCE_SECONDS)
	);
}
