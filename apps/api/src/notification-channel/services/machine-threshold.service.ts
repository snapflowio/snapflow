/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { MACHINE_THRESHOLD_PERCENT } from '@snapflow/schemas/machine/constants/machine-threshold.constants';
import { MachineThresholdMetric } from '../constants/machine-threshold.constants';
import type { MachineThresholdsDto } from '../dto/machine-threshold.dto';
import { MachineThreshold } from '../entities/machine-threshold.entity';

const LIMIT_FIELD = {
	[MachineThresholdMetric.CPU]: 'cpuPercent',
	[MachineThresholdMetric.MEMORY]: 'memoryPercent',
	[MachineThresholdMetric.DISK]: 'diskPercent',
} as const satisfies Record<MachineThresholdMetric, keyof MachineThresholdsDto>;

@Injectable()
export class MachineThresholdService {
	constructor(private readonly entityManager: EntityManager) {}

	async get(machineId: string): Promise<MachineThresholdsDto> {
		const thresholds = await this.entityManager.find(MachineThreshold, {
			machineId,
		});
		const limits: MachineThresholdsDto = {
			cpuPercent: MACHINE_THRESHOLD_PERCENT.DEFAULT,
			memoryPercent: MACHINE_THRESHOLD_PERCENT.DEFAULT,
			diskPercent: MACHINE_THRESHOLD_PERCENT.DEFAULT,
		};
		for (const { metric, limitPercent } of thresholds) {
			limits[LIMIT_FIELD[metric]] = limitPercent;
		}
		return limits;
	}

	async set(
		machineId: string,
		limits: MachineThresholdsDto
	): Promise<MachineThresholdsDto> {
		await this.entityManager.upsertMany(
			MachineThreshold,
			Object.values(MachineThresholdMetric).map((metric) => ({
				machineId,
				metric,
				limitPercent: limits[LIMIT_FIELD[metric]],
				exceededSince: null,
				notifiedAt: null,
			}))
		);
		return limits;
	}
}
