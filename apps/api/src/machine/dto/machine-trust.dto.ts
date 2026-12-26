/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { machineRestrictionReasonSchema } from '../../billing/enums/machine-restriction-reason.enum';
import { machineTrustStageSchema } from '../../billing/enums/machine-trust-stage.enum';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import {
	basisPoints,
	nonnegativeInteger,
} from '../../common/dto/fields/number.field';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { MACHINE_QUALIFICATION_STATE } from '../constants/machine-qualification.constants';
import {
	MACHINE_FAULT_DOMAIN,
	MACHINE_RELIABILITY_OUTCOME,
	MACHINE_RELIABILITY_SEVERITY,
} from '../constants/machine-reliability.constants';
import type { MachineAssessment } from '../entities/machine-assessment.entity';
import type { MachineReliabilityEvent } from '../entities/machine-reliability-event.entity';
import { jobLifecyclePhaseSchema } from '../enums/job-lifecycle-phase.enum';
import { machineReliabilitySourceSchema } from '../enums/machine-reliability-source.enum';
import type { LatestMachineQualificationRow } from '../queries/machine-latest-qualification.query';
import { reliabilityEvidenceValue } from '../schemas/machine-reliability-evidence.schema';

const optionalTimestamp = nullableTimestamp.optional();

const machineTrustQualificationCheckSchema = contract(
	'MachineTrustQualificationCheck',
	z.object({
		checkId: z.string(),
		passed: z.boolean(),
		durationMs: z.number(),
		reasonCode: z.string(),
	})
);

export const machineTrustSchema = contract(
	'MachineTrust',
	z.object({
		machineId: z.string(),
		qualified: z.boolean(),
		trustStage: machineTrustStageSchema,
		reliabilityBasisPoints: basisPoints(
			'Lower confidence bound of the decayed success share, in basis points'
		),
		healthBasisPoints: basisPoints(
			'Recent health the trust circuit breaker restricts below, in basis points'
		),
		attestationBasisPoints: basisPoints(
			"Share of the machine's billed compute its signed receipts attested, in basis points"
		),
		uptimeBasisPoints: basisPoints(
			'Decayed share of time the platform saw the machine online, in basis points'
		),
		platformObservedEventCount: nonnegativeInteger.meta({
			description:
				'Window events the platform observed itself rather than the machine reported',
		}),
		platformCausedEventCount: nonnegativeInteger.meta({
			description:
				'Window events caused by a platform interruption, such as a lease that expired while the control plane was unavailable; they never count against the machine',
		}),
		successfulSamples: nonnegativeInteger,
		machineAttributableFailures: nonnegativeInteger,
		unattributedFailureCount: nonnegativeInteger,
		neutralEventCount: nonnegativeInteger,
		quarantinedLineCount: nonnegativeInteger.meta({
			description:
				'Billing lines quarantined from billing because evidence the machine signed failed audit',
		}),
		reconciledWindowCount: nonnegativeInteger,
		excludedWorkloadCount: nonnegativeInteger.meta({
			description: 'Workloads the machine is kept off after failing them',
		}),
		restrictionReason: machineRestrictionReasonSchema.nullable().optional(),
		restrictedUntil: optionalTimestamp,
		probationEndsAt: optionalTimestamp,
		relapseCount: nonnegativeInteger,
		qualificationReasons: z.array(z.string()),
		isolationBlockedBy: z.string().nullable().meta({
			description:
				'What made the last isolation check of a Windows machine fail, such as cpu-mitigations; null when it passed, has not run for the present Snapflow version and Windows build, or is not needed',
		}),
		qualificationExpiresAt: optionalTimestamp,
		observationWindowStartedAt: optionalTimestamp,
		observationWindowEndedAt: optionalTimestamp,
		qualificationState: z
			.enum(MACHINE_QUALIFICATION_STATE)
			.nullable()
			.optional(),
		qualificationReason: z.string().nullable().optional(),
		qualificationChecks: z.array(machineTrustQualificationCheckSchema),
	})
);

export type MachineTrustDto = z.input<typeof machineTrustSchema>;

export function toMachineTrustDto(
	assessment: MachineAssessment,
	qualification: LatestMachineQualificationRow | null,
	excludedWorkloadCount: number,
	isolationBlockedBy: string | null
): MachineTrustDto {
	return {
		machineId: assessment.machineId,
		qualified: assessment.qualified,
		trustStage: assessment.trustStage,
		reliabilityBasisPoints: assessment.reliabilityBasisPoints,
		healthBasisPoints: assessment.healthBasisPoints,
		attestationBasisPoints: assessment.attestationBasisPoints,
		uptimeBasisPoints: assessment.uptimeBasisPoints,
		platformObservedEventCount: assessment.platformObservedEventCount,
		platformCausedEventCount: assessment.platformCausedEventCount,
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
		isolationBlockedBy,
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

const machineReliabilityEventSchema = contract(
	'MachineReliabilityEvent',
	z.object({
		id: z.string(),
		machineId: z.string(),
		jobId: z.string().nullable().optional(),
		jobAttempt: z.int().nullable().optional(),
		workloadId: z.string().nullable().optional(),
		specGeneration: z.int().nullable().optional(),
		faultDomain: z.enum(MACHINE_FAULT_DOMAIN),
		phase: jobLifecyclePhaseSchema,
		outcome: z.enum(MACHINE_RELIABILITY_OUTCOME),
		severity: z.enum(MACHINE_RELIABILITY_SEVERITY),
		reasonCode: z.string(),
		evidenceDigest: z.string(),
		evidence: z.record(z.string(), reliabilityEvidenceValue()),
		source: machineReliabilitySourceSchema.meta({
			description:
				'Who observed the event: the platform outranks what the machine reports',
		}),
		eventKind: z.string(),
		observedAt: z.iso.datetime(),
	})
);

export type MachineReliabilityEventDto = z.input<
	typeof machineReliabilityEventSchema
>;

export function toMachineReliabilityEventDto(
	event: MachineReliabilityEvent
): MachineReliabilityEventDto {
	return {
		id: event.id,
		machineId: event.machineId,
		jobId: event.jobId,
		jobAttempt: event.jobAttempt,
		workloadId: event.workloadId,
		specGeneration: event.specGeneration,
		faultDomain: event.faultDomain,
		phase: event.phase,
		outcome: event.outcome,
		severity: event.severity,
		reasonCode: event.reasonCode,
		evidenceDigest: event.evidenceDigest,
		evidence: event.evidence,
		source: event.source,
		eventKind: event.eventKind,
		observedAt: event.observedAt.toISOString(),
	};
}

export const machineReliabilityEventPageSchema = cursorPage(
	'MachineReliabilityEventPage',
	machineReliabilityEventSchema
);

export type MachineReliabilityEventPageDto = z.input<
	typeof machineReliabilityEventPageSchema
>;
