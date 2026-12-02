/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type FilterQuery, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { Machine } from '../entities/machine.entity';
import { MachineState } from '../enums/machine-state.enum';
import { MachineNotFoundException } from '../exceptions/machine-not-found.exception';

@Injectable()
export class MachineService {
	constructor(private readonly entityManager: EntityManager) {}

	async findDrainingPage(
		afterId: string | null,
		limit: number
	): Promise<Machine[]> {
		return this.findActivePage({ draining: true }, afterId, limit);
	}

	async findWithdrawnPage(
		afterId: string | null,
		limit: number
	): Promise<Machine[]> {
		return this.findActivePage({ withdrawnAt: { $ne: null } }, afterId, limit);
	}

	async findReadyIdsPage(
		afterId: string | null,
		limit: number
	): Promise<string[]> {
		const machines = await this.entityManager.find(
			Machine,
			{
				state: MachineState.READY,
				...(afterId ? { id: { $gt: afterId } } : {}),
			},
			{ fields: ['id'], orderBy: { id: QueryOrder.ASC }, limit }
		);
		return machines.map(({ id }) => id);
	}

	async findOne(id: string): Promise<Machine | null> {
		return this.entityManager.findOne(Machine, { id });
	}

	async findOneOrFail(id: string): Promise<Machine> {
		const machine = await this.findOne(id);
		if (!machine) {
			throw new MachineNotFoundException(id);
		}
		return machine;
	}

	async findByIds(machineIds: readonly string[]): Promise<Machine[]> {
		if (machineIds.length === 0) {
			return [];
		}

		return this.entityManager.find(Machine, { id: { $in: machineIds } });
	}

	private async findActivePage(
		filter: FilterQuery<Machine>,
		afterId: string | null,
		limit: number
	): Promise<Machine[]> {
		return this.entityManager.find(
			Machine,
			{
				$and: [
					filter,
					{ state: { $ne: MachineState.DECOMMISSIONED } },
					afterId ? { id: { $gt: afterId } } : {},
				],
			},
			{ orderBy: { id: QueryOrder.ASC }, limit }
		);
	}
}
