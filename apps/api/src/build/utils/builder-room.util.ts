/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { CustomerMachineParams } from '../../machine/types/machine-scheduling.types';
import { BUILDER_RESOURCES } from '../constants/build.constants';

export function withBuilderRoom(
	parameters: CustomerMachineParams
): CustomerMachineParams {
	const { cpu = 0, memoryGiB = 0, diskGiB = 0 } = parameters;
	return {
		...parameters,
		cpu: Math.max(cpu, BUILDER_RESOURCES.cpu),
		memoryGiB: Math.max(memoryGiB, BUILDER_RESOURCES.memory),
		diskGiB: Math.max(diskGiB, BUILDER_RESOURCES.disk),
	};
}
