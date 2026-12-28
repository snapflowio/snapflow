/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';
import { SECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';

export const MachineThresholdMetric = {
	CPU: 'CPU',
	MEMORY: 'Memory',
	DISK: 'Disk',
} as const;

export type MachineThresholdMetric =
	(typeof MachineThresholdMetric)[keyof typeof MachineThresholdMetric];

export const MACHINE_THRESHOLD = {
	RECOVERY_MARGIN_PERCENT: 5,
	SUSTAINED_SECONDS: 5 * SECONDS_PER_MINUTE,
} as const;

export const MACHINE_THRESHOLD_SCAN = {
	expression: CronExpression.EVERY_MINUTE,
	jobName: 'scan-machine-thresholds',
} as const;
