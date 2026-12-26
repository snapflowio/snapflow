/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MachineHealthGap } from '../../machine/entities/machine-health-gap.entity';

export function machineHealthGaps(
	manager: EntityManager,
	machineId: string,
	startAt: Date,
	endAt: Date
) {
	return manager.find(
		MachineHealthGap,
		{ machineId, startAt: { $lt: endAt }, endAt: { $gt: startAt } },
		{ fields: ['startAt', 'endAt'] }
	);
}
