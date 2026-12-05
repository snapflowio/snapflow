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
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type {
	MachineReliabilityEventDto,
	MachineTrustDto,
} from '../dto/machine-trust.dto';
import { MachineAssessment } from '../entities/machine-assessment.entity';
import { MachineReliabilityEvent } from '../entities/machine-reliability-event.entity';
import { MachineApiErrorCode } from '../enums/machine-api-error-code.enum';
import { latestMachineQualification } from '../queries/machine-latest-qualification.query';
import { machineExcludedWorkloadCount } from '../queries/machine-placement-trust.query';

@Injectable()
export class MachineTrustService {
	constructor(private readonly entityManager: EntityManager) {}

	async getMachineTrust(machineId: string): Promise<MachineTrustDto> {
		const [assessment, qualification, excludedWorkloadCount] =
			await Promise.all([
				this.entityManager.findOne(MachineAssessment, { machineId }),
				latestMachineQualification(this.entityManager, machineId),
				machineExcludedWorkloadCount(this.entityManager, machineId),
			]);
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
			neutralEventCount: assessment.neutralEventCount,
			quarantinedLineCount: assessment.quarantinedLineCount,
			reconciledWindowCount: assessment.reconciledWindowCount,
			excludedWorkloadCount,
			restrictionReason: assessment.restrictionReason,
			restrictedUntil: toIsoStringOrNull(assessment.restrictedUntil),
			probationEndsAt: toIsoStringOrNull(assessment.probationEndsAt),
			relapseCount: assessment.relapseCount,
			qualificationReasons: assessment.qualificationReasons,
			qualificationExpiresAt: toIsoStringOrNull(
				assessment.qualificationExpiresAt
			),
			observationWindowStartedAt: toIsoStringOrNull(
				assessment.observationWindowStartedAt
			),
			observationWindowEndedAt: toIsoStringOrNull(
				assessment.observationWindowEndedAt
			),
			qualificationState: qualification?.state ?? null,
			qualificationReason: qualification?.reasonCode ?? null,
			qualificationChecks: qualification?.checkResults ?? [],
		};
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
		return { ...page, items: page.items.map(reliabilityEventDto) };
	}
}

function reliabilityEventDto(
	event: MachineReliabilityEvent
): MachineReliabilityEventDto {
	return {
		id: event.id,
		machineId: event.machineId,
		jobId: event.jobId,
		jobAttempt: event.jobAttempt,
		sandboxId: event.sandboxId,
		specGeneration: event.specGeneration,
		faultDomain: event.faultDomain,
		phase: event.phase,
		outcome: event.outcome,
		severity: event.severity,
		reasonCode: event.reasonCode,
		evidenceDigest: event.evidenceDigest,
		evidence: event.evidence,
		source: event.source,
		selfDealt: event.selfDealt,
		eventKind: event.eventKind,
		observedAt: event.observedAt.toISOString(),
	};
}
