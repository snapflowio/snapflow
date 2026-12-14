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
import { errorMessage } from '../../../common/utils/error/error.util';
import { machinesDueForReassessment } from '../../queries/machine-reassessment.query';
import { MachineAssessmentService } from './machine-assessment.service';

@Injectable()
export class MachineReassessmentService {
	private readonly logger = new Logger(MachineReassessmentService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly assessments: MachineAssessmentService
	) {}

	async reassessDue(): Promise<void> {
		await RequestContext.create(this.entityManager, async () => {
			const machineIds = await machinesDueForReassessment(this.entityManager);
			for (const id of machineIds) {
				try {
					await this.entityManager.transactional((manager) =>
						this.assessments.assess(manager, id)
					);
				} catch (error) {
					this.logger.error(
						`Failed to reassess machine ${id}: ${errorMessage(error)}`
					);
				}
			}
		});
	}
}
