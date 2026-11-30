/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, NotFoundException } from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import type { MachineTrustDto } from '../dto/machine-trust.dto';
import { MachineAssessment } from '../entities/machine-assessment.entity';
import { MachineApiErrorCode } from '../enums/machine-api-error-code.enum';
import { machineExcludedWorkloadCount } from '../queries/machine-placement-trust.query';

@Injectable()
export class MachineTrustService {
	constructor(private readonly entityManager: EntityManager) {}

	async getMachineTrust(machineId: string): Promise<MachineTrustDto> {
		const assessment = await this.entityManager.findOne(MachineAssessment, {
			machineId,
		});
		if (!assessment) {
			throw new NotFoundException(
				apiError(
					MachineApiErrorCode.ASSESSMENT_NOT_FOUND,
					'The machine has no trust assessment yet. Wait for its qualification to finish, then try again.'
				)
			);
		}
		return {
			machineId,
			qualified: assessment.qualified,
			trustStage: assessment.trustStage,
			reliabilityBasisPoints: assessment.reliabilityBasisPoints,
			healthBasisPoints: assessment.healthBasisPoints,
			attestationBasisPoints: assessment.attestationBasisPoints,
			uptimeBasisPoints: assessment.uptimeBasisPoints,
			platformObservedEventCount: assessment.platformObservedEventCount,
			successfulSamples: assessment.successfulSamples,
			machineAttributableFailures: assessment.machineAttributableFailures,
			unattributedFailureCount: assessment.unattributedFailureCount,
			quarantinedLineCount: assessment.quarantinedLineCount,
			excludedWorkloadCount: await machineExcludedWorkloadCount(
				this.entityManager,
				machineId
			),
			restrictionReason: assessment.restrictionReason,
			restrictedUntil: assessment.restrictedUntil?.toISOString() ?? null,
			probationEndsAt: assessment.probationEndsAt?.toISOString() ?? null,
			relapseCount: assessment.relapseCount,
			qualificationReasons: assessment.qualificationReasons,
			qualificationExpiresAt:
				assessment.qualificationExpiresAt?.toISOString() ?? null,
		};
	}
}
