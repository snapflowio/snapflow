/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { CursorPage } from '../../common/dto/cursor-page.dto';
import { apiError } from '../../common/utils/error/api-error.util';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import {
	type MachineReliabilityEventDto,
	type MachineTrustDto,
	toMachineReliabilityEventDto,
	toMachineTrustDto,
} from '../dto/machine-trust.dto';
import { MachineAssessment } from '../entities/machine-assessment.entity';
import { MachineReliabilityEvent } from '../entities/machine-reliability-event.entity';
import { MachineApiErrorCode } from '../enums/machine-api-error-code.enum';
import { isolationHold } from '../queries/machine-isolation.query';
import { latestMachineQualification } from '../queries/machine-latest-qualification.query';
import { machineExcludedWorkloadCount } from '../queries/machine-placement-trust.query';

@Injectable()
export class MachineTrustService {
	constructor(private readonly entityManager: EntityManager) {}

	async getMachineTrust(machineId: string): Promise<MachineTrustDto> {
		const [assessment, qualification, excludedWorkloadCount, isolation] =
			await Promise.all([
				this.entityManager.findOne(MachineAssessment, { machineId }),
				latestMachineQualification(this.entityManager, machineId),
				machineExcludedWorkloadCount(this.entityManager, machineId),
				isolationHold(this.entityManager, machineId),
			]);
		if (!assessment) {
			throw new NotFoundException(
				apiError(
					MachineApiErrorCode.ASSESSMENT_NOT_FOUND,
					'The machine has no trust assessment yet. Wait for its qualification to finish, then try again.'
				)
			);
		}
		return toMachineTrustDto(
			assessment,
			qualification,
			excludedWorkloadCount,
			isolation?.blockedBy ?? null
		);
	}

	async listReliabilityEvents(
		machineId: string,
		limit: number,
		cursor?: string
	): Promise<CursorPage<MachineReliabilityEventDto>> {
		const page = await findCursorPage(
			this.entityManager,
			MachineReliabilityEvent,
			{
				where: { machineId },
				orderBy: {
					observedAt: QueryOrder.DESC,
					id: QueryOrder.DESC,
				},
				limit,
				cursor,
			}
		);
		return { ...page, items: page.items.map(toMachineReliabilityEventDto) };
	}
}
