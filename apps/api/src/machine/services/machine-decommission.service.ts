/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { errorMessage, errorStack } from '../../common/utils/error/error.util';
import { retiringVolumeCounts } from '../../volume/queries/volume-retirement.query';
import { WORKLOAD_WORKER_LIMITS } from '../../workload/constants/workload.constants';
import { revocationsToSettle } from '../queries/machine-evacuation.query';
import { vacatedMachineIds } from '../queries/machine-vacated.query';
import { MachineAdministrationService } from './machine-administration.service';
import { MachineRevocationService } from './machine-revocation.service';

@Injectable()
export class MachineDecommissionService {
	private readonly logger = new Logger(MachineDecommissionService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineAdministration: MachineAdministrationService,
		private readonly revocations: MachineRevocationService
	) {}

	async handleCheckDecommissionMachines() {
		await RequestContext.create(this.entityManager, async () => {
			await this.settleRevocations();
			await this.decommissionVacated();
		});
	}

	private async settleRevocations(): Promise<void> {
		const limit = WORKLOAD_WORKER_LIMITS.machineDecommissionBatchSize;
		let after: string | null = null;
		do {
			const page = await revocationsToSettle(this.entityManager, after, limit);
			for (const { machineId } of page) await this.settle(machineId);
			after = page.length === limit ? (page.at(-1)?.id ?? null) : null;
		} while (after !== null);
	}

	private async settle(machineId: string): Promise<void> {
		try {
			await this.revocations.settle(machineId);
		} catch (error) {
			this.logger.error(
				`Could not settle the revocation of machine ${machineId}: ${errorMessage(error)}`,
				errorStack(error)
			);
		}
	}

	private async decommissionVacated(): Promise<void> {
		const vacated = await vacatedMachineIds(this.entityManager);
		const retiringVolumes = await retiringVolumeCounts(
			this.entityManager,
			vacated
		);
		const finished = vacated
			.filter((machineId) => !retiringVolumes.has(machineId))
			.slice(0, WORKLOAD_WORKER_LIMITS.machineDecommissionBatchSize);
		for (const machineId of finished) {
			try {
				if (await this.machineAdministration.decommission(machineId)) {
					this.logger.log(`Machine ${machineId} decommissioned`);
				}
			} catch (error) {
				this.logger.error(
					`Could not decommission machine ${machineId}: ${errorMessage(error)}`,
					errorStack(error)
				);
			}
		}
	}
}
