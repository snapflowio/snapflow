/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { addDays } from '../../common/utils/time.util';
import type { Machine } from '../../machine/entities/machine.entity';
import { SERVICE_RELOCATION_DEADLINE_DAYS } from '../constants/draining-machine.constants';

export function relocationEnded({
	withdrawnAt,
}: Pick<Machine, 'withdrawnAt'>): boolean {
	return (
		withdrawnAt !== null &&
		addDays(withdrawnAt, SERVICE_RELOCATION_DEADLINE_DAYS) <= new Date()
	);
}
