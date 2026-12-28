/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const MACHINE_TRUST_LIMITS = {
	RESTRICTION_REASON: 64,
} as const;

export const MachineTrustHoldReason = {
	COOLDOWN: 'trust_cooldown',
	REQUALIFICATION_REQUIRED: 'trust_requalification_required',
} as const;

export const MACHINE_ASSESSMENT_REASON = {
	MACHINE_IDENTITY_MISSING: 'machine_identity_missing',
	CAPACITY_OBSERVATION_MISSING: 'capacity_observation_missing',
	HYPERVISOR_UNAVAILABLE: 'hypervisor_unavailable',
	FUNCTIONAL_QUALIFICATION_REQUIRED: 'functional_qualification_required',
	VERIFIED_BENCHMARK_REQUIRED: 'verified_benchmark_required',
	HARDWARE_CHANGED: 'hardware_changed',
	ISOLATION_PROBE_REQUIRED: 'isolation_probe_required',
	ISOLATION_PROBE_FAILED: 'isolation_probe_failed',
} as const;

export const MACHINE_TRUST_POLICY = {
	observationWindowDays: 30,
	evidenceHalfLifeHours: 168,
	reliabilityZScore: 1.96,
	tripZScore: 1.645,
	createSuccessObjective: 0.95,
	unattributedFailureWeight: 0.5,
	machineReportedSuccessWeight: 0.5,
	minimumAttestationWindowMass: 10,
	restrictAttestationBasisPoints: 9_000,
	establishedAttestationBasisPoints: 9_900,
	cooldownBaseMinutes: 15,
	cooldownMaximumMinutes: 1_440,
	probationBaseMinutes: 60,
	probationMaximumMinutes: 10_080,
	backoffMultiplier: 2,
	relapseResetDays: 7,
	reassessmentIntervalMinutes: 5,
	reassessmentBatchSize: 100,
} as const;

export const MAJORITY_SHARE = 0.5;

export const MINIMUM_CONFIDENT_SAMPLES = Math.ceil(
	MACHINE_TRUST_POLICY.tripZScore ** 2
);

const MACHINE_RELIABILITY_RETENTION_MARGIN_DAYS = 1;

export const MACHINE_RELIABILITY_RETENTION = {
	retentionDays:
		MACHINE_TRUST_POLICY.observationWindowDays +
		MACHINE_RELIABILITY_RETENTION_MARGIN_DAYS,
	batchSize: 1_000,
	maximumBatches: 100,
} as const;

export const HALF_LIFE_DECAY_BASE = 0.5;

export const MACHINE_EXPOSURE_CEILING_CENTS = {
	PROBATIONARY: 1_000,
	ESTABLISHED: 10_000,
	HOST: 50_000,
} as const;
