/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { MACHINE_THRESHOLD_PERCENT } from '@snapflow/schemas/machine/constants/machine-threshold.constants';
import * as z from 'zod';

const limitPercent = (usage: string) =>
	z
		.int()
		.min(MACHINE_THRESHOLD_PERCENT.MINIMUM)
		.max(MACHINE_THRESHOLD_PERCENT.MAXIMUM)
		.nullable()
		.meta({
			description: `${usage} usage in percent that raises an alert when the machine stays at or above it; null turns the alert off`,
			example: MACHINE_THRESHOLD_PERCENT.DEFAULT,
		});

export const machineThresholdsSchema = contract(
	'MachineThresholds',
	z.strictObject({
		cpuPercent: limitPercent('CPU'),
		memoryPercent: limitPercent('Memory'),
		diskPercent: limitPercent('Disk'),
	})
);

export type MachineThresholdsDto = z.output<typeof machineThresholdsSchema>;
